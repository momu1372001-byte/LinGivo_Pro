/**
 * Phase 4 — deterministic extraction of the approved Lingivo v51 source.
 *
 * Only explicitly located data literals are read. The application code is
 * never evaluated. Node's VM is used only to parse isolated literal
 * expressions in an empty context; no extracted function is invoked.
 *
 * Outputs:
 * - data/source/lingivo-v51/source-catalog.json (lossless static source data)
 * - src/content/{units,lessons,stories,dialogues,vocabulary}/v51/*.json
 * - scripts/extraction-report.json
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = join(ROOT, 'public', 'Lingivo-v51.html');
const EXPECTED_GIT_BLOB = 'ba988599b094d9c22c65daeed22fd15316a1e312';
const html = readFileSync(SOURCE, 'utf8');
const blobSha = createHash('sha1')
  .update(Buffer.from(`blob ${Buffer.byteLength(html)}\0`))
  .update(html)
  .digest('hex');

if (blobSha !== EXPECTED_GIT_BLOB) {
  throw new Error(`Approved v51 source mismatch: expected ${EXPECTED_GIT_BLOB}, received ${blobSha}`);
}

function skipSpace(index) {
  while (index < html.length && /\s/.test(html[index])) index++;
  return index;
}

/** Read one JS expression without crossing its balanced closing delimiter. */
function readExpression(start, mode = 'literal') {
  let i = skipSpace(start);
  const first = html[i];
  if (!first) throw new Error('Unexpected end of source while reading expression');
  const stack = [];
  let quote = null;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;
  const matching = { ')': '(', ']': '[', '}': '{' };

  for (; i < html.length; i++) {
    const ch = html[i];
    const next = html[i + 1];

    if (lineComment) {
      if (ch === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (ch === '*' && next === '/') { blockComment = false; i++; }
      continue;
    }
    if (quote) {
      if (escaped) { escaped = false; continue; }
      if (ch === '\\') { escaped = true; continue; }
      if (ch === quote) {
        quote = null;
        if (mode === 'string') return html.slice(skipSpace(start), i + 1);
      }
      continue;
    }
    if (ch === '/' && next === '/') { lineComment = true; i++; continue; }
    if (ch === '/' && next === '*') { blockComment = true; i++; continue; }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      if (mode === 'string' && stack.length === 0 && i === skipSpace(start)) {
        // A complete string may be followed by methods, so string mode is
        // used only when the marker is known to point at a bare string.
      }
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') {
      stack.push(ch);
      continue;
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      if (!stack.length || stack[stack.length - 1] !== matching[ch]) {
        throw new Error(`Unbalanced delimiter near source offset ${i}`);
      }
      stack.pop();
      if (stack.length === 0) return html.slice(skipSpace(start), i + 1);
      continue;
    }
    if (mode === 'statement' && ch === ';' && stack.length === 0) {
      return html.slice(skipSpace(start), i).trim();
    }
  }
  if (quote || stack.length) throw new Error(`Unclosed expression beginning at offset ${start}`);
  if (mode === 'statement') return html.slice(skipSpace(start), i).trim();
  throw new Error(`Could not determine expression boundary at offset ${start}`);
}

function expressionAfter(marker, occurrence = 0, mode = 'literal') {
  let from = 0;
  let at = -1;
  for (let n = 0; n <= occurrence; n++) {
    at = html.indexOf(marker, from);
    if (at < 0) throw new Error(`Source marker not found: ${marker} (occurrence ${occurrence})`);
    from = at + marker.length;
  }
  return readExpression(at + marker.length, mode);
}

function parseAt(marker) {
  const at = html.indexOf(marker);
  if (at < 0) throw new Error(`Source marker not found: ${marker}`);
  const expression = readExpression(at, 'literal');
  return vm.runInNewContext(`(${expression})`, Object.create(null), {
    timeout: 1000,
    contextCodeGeneration: { strings: false, wasm: false },
  });
}

function parseData(marker, occurrence = 0, mode = 'literal') {
  const expression = expressionAfter(marker, occurrence, mode);
  try {
    return vm.runInNewContext(`(${expression})`, Object.create(null), {
      timeout: 1000,
      contextCodeGeneration: { strings: false, wasm: false },
    });
  } catch (error) {
    throw new Error(`Unable to parse source data at "${marker}": ${error.message}`);
  }
}

function allTemplateData(marker) {
  const values = [];
  let from = 0;
  while (true) {
    const at = html.indexOf(marker, from);
    if (at < 0) break;
    const start = skipSpace(at + marker.length);
    from = start + 1;
    if (html[start] !== '`') continue;
    let end = start + 1;
    for (; end < html.length; end++) {
      if (html[end] === '\\') { end++; continue; }
      if (html[end] === '`') break;
    }
    if (end >= html.length) throw new Error('Unclosed template data after ' + marker);
    const expression = html.slice(start, end + 1);
    values.push(vm.runInNewContext('(' + expression + ')', Object.create(null), {
      timeout: 1000,
      contextCodeGeneration: { strings: false, wasm: false },
    }));
  }
  return values;
}
function callArguments(marker) {
  const at = html.indexOf(marker);
  if (at < 0) throw new Error(`Source call not found: ${marker}`);
  const open = at + marker.length - 1;
  const expression = readExpression(open, 'literal');
  return vm.runInNewContext(`([${expression.slice(1, -1)}])`, Object.create(null), {
    timeout: 1000,
    contextCodeGeneration: { strings: false, wasm: false },
  });
}

function stringsIn(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((item) => stringsIn(item, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((item) => stringsIn(item, out));
  return out;
}

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

function resetOutput(path) {
  rmSync(path, { recursive: true, force: true });
  mkdirSync(path, { recursive: true });
}

const W = parseData('const W=');
const Lbase = parseData('const L=', 2);
const NU = parseData('const NU=');
const UX = parseData('const UX=');
const NX = parseData('const NX=');
const STORIESbase = parseData('const STORIES=');
const storyAdditions = callArguments('STORIES.push(');
const IMM = parseData('const IMM=');
const ND = parseData('const ND=');
const N = parseData('const N=', 2);
const LR = parseData('const LR=');
const TP = parseData('const TP=');
const appendedTopics = callArguments('TP.push(');
if (appendedTopics.length !== 1 || !Array.isArray(appendedTopics[0])) {
  throw new Error(`Expected the approved late-added topic entry, found ${appendedTopics.length}`);
}
TP.push(...appendedTopics);
const TPM = parseData('TPM=');
const LVN = parseData('LVN=');
const CHATS = parseData('const CHATS=');
for (const id of ['nova', 'holmes', 'red']) {
  CHATS[id] = parseData(`CHATS.${id}=`);
}
for (const id of ['emma', 'jack', 'brown']) {
  Object.assign(CHATS[id], parseData(`Object.assign(CHATS.${id},`));
}

// The approved source appends roleplay worlds through isolated, data-only IIFEs.
// Evaluate only these six literal-data builders with the CHATS object injected;
// no application runtime, DOM, timers, storage, or network APIs are available.
let chatBuilderCount = 0;
let chatBuilderFrom = 0;
while (true) {
  const at = html.indexOf(';(function(){const add=', chatBuilderFrom);
  if (at < 0) break;
  const expression = readExpression(at + 1, 'literal');
  if (!expression.startsWith('(function(){const add=') || !expression.includes('CHATS[k]=')) {
    throw new Error(`Unexpected immersion data builder at source offset ${at}`);
  }
  vm.runInNewContext(expression + '()', { CHATS }, {
    timeout: 1000,
    contextCodeGeneration: { strings: false, wasm: false },
  });
  chatBuilderCount++;
  chatBuilderFrom = at + 1 + expression.length;
}
if (chatBuilderCount !== 6) {
  throw new Error(`Expected six isolated immersion data builders, found ${chatBuilderCount}`);
}
if (Object.keys(CHATS).length !== 56) {
  throw new Error(`Immersion world inventory mismatch: expected 56, found ${Object.keys(CHATS).length}`);
}
const GEN = parseData('const GEN=');
const GR = parseData('const GR=');
const PH = parseData('const PH=');
const VB = parseData('const VB=', 0, 'statement');
const ID = parseData('const ID=');
const AL = parseData('const AL=', 1, 'statement');
const NM = parseData('const NM=', 0, 'statement');
const QT = parseData('const QT=');
const SU = parseData('const SU=');
const ACHraw = parseData('const ACH=');
const placementQuestions = parseData('const Q=', 3);

const extraSentences = parseAt("[[2,['I want a cup of coffee.'");
const L = structuredClone(Lbase);
for (const [lessonIndex, sentence] of extraSentences) {
  if (!L[lessonIndex]) throw new Error(`Extra sentence references missing lesson index ${lessonIndex}`);
  L[lessonIndex].s.push(sentence);
}

const storyRows = [...STORIESbase, ...storyAdditions];
const dBlocks = allTemplateData('const D=');
if (dBlocks.length !== 2) throw new Error(`Expected two dialogue data blocks, found ${dBlocks.length}`);

function splitPair(value) {
  const at = value.indexOf('=');
  return at < 0 ? [value, ''] : [value.slice(0, at), value.slice(at + 1)];
}

function parseDBlock(block, layout) {
  return block.split('\n').filter(Boolean).map((row, index) => {
    const fields = row.split('|');
    if (layout === 'day') {
      if (fields.length < 7) throw new Error(`Malformed daily dialogue row ${fields[0]}`);
      return {
        id: fields[0], title: fields[1], emoji: fields[2], level: fields[3],
        speaker: fields[4], speakerEmoji: fields[5],
        lines: fields.slice(6).map(splitPair), sourceRow: row, sourceIndex: index,
      };
    }
    if (fields.length < 9) throw new Error(`Malformed immersion dialogue row ${fields[0]}`);
    return {
      id: fields[0], title: fields[1], arabicTitle: fields[2], emoji: fields[3],
      level: fields[4], topicIndex: Number(fields[5]), speaker: fields[6],
      speakerEmoji: fields[7], lines: fields.slice(8).map(splitPair),
      sourceRow: row, sourceIndex: index,
    };
  });
}

const dailyRows = parseDBlock(dBlocks[0], 'day');
const immersionRows = parseDBlock(dBlocks[1], 'immersion');
const myDayTopicIndex = TP.findIndex((topic) => topic[0] === 'My Day');
if (myDayTopicIndex !== 10) throw new Error(`Unexpected My Day topic index: ${myDayTopicIndex}`);
dailyRows.forEach((item) => {
  item.topicIndex = myDayTopicIndex;
  TPM[item.id] = myDayTopicIndex;
});

const rawSource = {
  source: { file: 'public/Lingivo-v51.html', gitBlobSha: blobSha, bytes: Buffer.byteLength(html) },
  dictionary: W,
  lessons: { core: Lbase, appendedSentences: extraSentences, extended: NU, coreExercises: UX, extendedExercises: NX },
  stories: storyRows,
  dialogues: { core: IMM, extended: ND, intermediate: N, daily: dailyRows, immersion: immersionRows },
  dialogueLookups: { speakers: LR, topics: TP, topicByDialogue: TPM, levelNames: LVN },
  immersionWorlds: CHATS,
  vocabulary: {
    grammar: GR, phrases: PH, irregularVerbs: VB, idioms: ID, alphabet: AL,
    numbers: NM, quotes: QT, encouragement: SU, generalReplies: GEN,
    achievements: ACHraw.map((row) => row.slice(0, 3)),
  },
  placementQuestions,
};

const directories = {
  units: join(ROOT, 'src/content/units/v51'),
  lessons: join(ROOT, 'src/content/lessons/v51'),
  stories: join(ROOT, 'src/content/stories/v51'),
  dialogues: join(ROOT, 'src/content/dialogues/v51'),
  vocabulary: join(ROOT, 'src/content/vocabulary/v51'),
};
Object.values(directories).forEach(resetOutput);

const levelOf = (title) => title.startsWith('Advanced ') ? 'B1' : title.startsWith('Intermediate ') ? 'A2' : 'A1';
const unitForLevel = { A1: 'v51-basic', A2: 'v51-intermediate', B1: 'v51-advanced' };
const unitTitles = {
  A1: { title: 'Basic lessons', order: 1 },
  A2: { title: 'Intermediate lessons', order: 2 },
  B1: { title: 'Advanced lessons', order: 3 },
};
const lessons = [...L, ...NU];
const exerciseRows = [...UX, ...NX];
const unitLessonIds = { A1: [], A2: [], B1: [] };
const lessonFiles = [];

function parseExercise(row, rowIndex, lessonId, questionIndex) {
  const fields = row.split('|');
  const kind = ['reading', 'fill', 'reply', 'vocabulary'][rowIndex];
  let prompt = '';
  let optionsText = '';
  let answerIndex = -1;
  let hint;
  let passage;
  let passageTranslation;
  if (kind === 'reading' && fields.length === 5) {
    [passage, passageTranslation, prompt, optionsText] = fields;
    answerIndex = Number(fields[4]);
  } else if ((kind === 'fill' || kind === 'vocabulary') && fields.length === 4) {
    [prompt, optionsText] = fields;
    answerIndex = Number(fields[2]);
    hint = fields[3];
  } else if (kind === 'reply' && fields.length === 3) {
    [prompt, optionsText] = fields;
    answerIndex = Number(fields[2]);
  } else {
    return {
      id: `${lessonId}-question-${questionIndex + 1}`,
      type: 'custom',
      prompt: row,
      answer: '',
      metadata: { sourceKind: kind, rawRow: row, parseStatus: 'unrecognized-format' },
    };
  }
  const options = optionsText.split(';');
  if (!Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= options.length) {
    return {
      id: `${lessonId}-question-${questionIndex + 1}`,
      type: 'custom',
      prompt: row,
      answer: '',
      metadata: { sourceKind: kind, rawRow: row, parseStatus: 'invalid-answer-index' },
    };
  }
  return {
    id: `${lessonId}-question-${questionIndex + 1}`,
    type: kind === 'reading' ? 'reading' : kind === 'fill' ? 'fill-blank' : 'multiple-choice',
    prompt,
    answer: options[answerIndex],
    options,
    correctIndex: answerIndex,
    ...(hint ? { hint } : {}),
    metadata: {
      sourceKind: kind,
      rawRow: row,
      ...(passage !== undefined ? { passage, passageTranslation } : {}),
    },
  };
}

lessons.forEach((lesson, index) => {
  const title = lesson.t ?? lesson[0];
  const arabicTitle = lesson.a ?? lesson[1];
  const level = levelOf(title);
  const unitId = unitForLevel[level];
  const id = `v51-lesson-${String(index + 1).padStart(2, '0')}`;
  unitLessonIds[level].push(id);

  const sourceWords = lesson.w ?? lesson[2].map((entry) => entry.split('|')[0]);
  const words = sourceWords.map((key, wordIndex) => {
    const value = W[key] ?? [key, '', '', ''];
    return {
      id: `${id}-word-${wordIndex + 1}`,
      english: value[0],
      translation: value[1],
      ...(value[2] ? { emoji: value[2] } : {}),
      ...(value[3] ? { pronunciation: { ipa: value[3] } } : {}),
      metadata: { sourceKey: key },
    };
  });

  const sentenceRows = lesson.s ?? lesson[3].map((entry) => [entry[0], entry[1]]);
  const sentences = sentenceRows.map((sentence, sentenceIndex) => ({
    id: `${id}-sentence-${sentenceIndex + 1}`,
    english: sentence[0],
    translation: sentence[1],
    metadata: {
      ...(sentence[2] ? { sourceWordTokens: sentence[2] } : {}),
      ...(sentence[3] ? { sourceDistractors: sentence[3] } : {}),
    },
  }));

  const rows = exerciseRows[index] ?? [];
  const exercises = rows.map((row, rowIndex) => parseExercise(row, rowIndex, id, rowIndex));
  const steps = [];
  if (words.length) steps.push({ id: `${id}-vocabulary`, type: 'vocabulary', items: words });
  if (sentences.length) steps.push({ id: `${id}-sentences`, type: 'sentences', items: sentences });
  if (exercises.length) steps.push({ id: `${id}-exercises`, type: 'exercises', items: exercises });

  lessonFiles.push({
    schemaVersion: 1, type: 'lesson', id, title, description: arabicTitle,
    unitId, level, order: index + 1, steps,
    metadata: {
      source: 'Lingivo-v51.html',
      sourceSection: index < L.length ? 'L' : 'NU',
      sourceIndex: index < L.length ? index : index - L.length,
      sourceData: lesson,
      sourceExerciseRows: rows,
    },
  });
});

for (const [level, unit] of Object.entries(unitTitles)) {
  writeJson(join(directories.units, `${unitForLevel[level]}.json`), {
    schemaVersion: 1, type: 'unit', id: unitForLevel[level],
    title: unit.title, level, order: unit.order,
    lessons: unitLessonIds[level],
    metadata: { source: 'Lingivo-v51.html', grouping: 'derived from source lesson title prefixes' },
  });
}
lessonFiles.forEach((item) => writeJson(join(directories.lessons, `${item.id}.json`), item));

storyRows.forEach((story, index) => {
  writeJson(join(directories.stories, `${story.id}.json`), {
    schemaVersion: 1, type: 'story', id: story.id,
    title: story.t, level: story.l, order: index + 1,
    premium: story.pr === 1 || story.pr === true,
    pages: story.p.map((page, pageIndex) => ({
      id: `${story.id}-page-${pageIndex + 1}`,
      text: page[0], translation: page[1],
    })),
    metadata: {
      source: 'Lingivo-v51.html',
      emoji: story.e,
      ...(story.g !== undefined ? { category: story.g } : {}),
      ...(story.c !== undefined ? { color: story.c } : {}),
      sourceData: story,
    },
  });
});

const dialogueRows = [];
for (const [index, item] of IMM.entries()) {
  dialogueRows.push({
    id: item.id, title: item.t, level: 'A1', speaker: LR[item.id]?.[0] ?? 'Partner',
    speakerEmoji: LR[item.id]?.[1], emoji: item.e, lines: item.d,
    sourceData: item, sourceKind: 'IMM', sourceIndex: index,
  });
}
for (const [index, item] of ND.entries()) {
  dialogueRows.push({
    id: item[0], title: item[1], level: item[3], speaker: item[4],
    speakerEmoji: item[5], emoji: item[2], lines: item[6],
    sourceData: item, sourceKind: 'ND', sourceIndex: index,
  });
}
for (const [index, item] of N.entries()) {
  dialogueRows.push({
    id: item[0], title: item[1], level: item[3], topicIndex: item[4],
    speaker: item[5], speakerEmoji: item[6], emoji: item[2], lines: item[7],
    sourceData: item, sourceKind: 'N', sourceIndex: index,
  });
}
for (const item of dailyRows) dialogueRows.push({ ...item, sourceKind: 'D-daily' });
for (const item of immersionRows) dialogueRows.push({ ...item, sourceKind: 'D-immersion' });

const seenDialogueIds = new Set();
dialogueRows.forEach((dialogue, index) => {
  if (seenDialogueIds.has(dialogue.id)) throw new Error(`Duplicate source dialogue id: ${dialogue.id}`);
  seenDialogueIds.add(dialogue.id);
  const topicIndex = dialogue.topicIndex ?? TPM[dialogue.id];
  writeJson(join(directories.dialogues, `${dialogue.id}.json`), {
    schemaVersion: 1, type: 'dialogue', id: dialogue.id,
    title: dialogue.title, level: dialogue.level || 'A1', order: index + 1,
    lines: dialogue.lines.map((line, lineIndex) => ({
      id: `${dialogue.id}-line-${lineIndex + 1}`,
      speaker: dialogue.speaker,
      english: line[0],
      translation: line[1],
    })),
    metadata: {
      source: 'Lingivo-v51.html',
      sourceKind: dialogue.sourceKind,
      speakerEmoji: dialogue.speakerEmoji,
      emoji: dialogue.emoji,
      ...(dialogue.arabicTitle ? { arabicTitle: dialogue.arabicTitle } : {}),
      ...(topicIndex !== undefined ? { topicIndex, topic: TP[topicIndex]?.[0], topicEmoji: TP[topicIndex]?.[1], topicColor: TP[topicIndex]?.[2], topicBackground: TP[topicIndex]?.[3] } : {}),
      sourceData: dialogue.sourceData ?? dialogue.sourceRow,
    },
  });
});

Object.entries(CHATS).forEach(([key, world], index) => {
  const level = String(world.d || '').match(/\b(A1|A2|B1|B2|C1|C2)\b/)?.[1] ?? 'A1';
  writeJson(join(directories.dialogues, `immersion-${key}.json`), {
    schemaVersion: 1, type: 'dialogue', id: `immersion-${key}`,
    title: world.t, level, order: 1000 + index,
    lines: world.T.map((turn, turnIndex) => ({
      id: `${key}-turn-${turnIndex + 1}`,
      speaker: world.n, english: turn[0], translation: turn[1],
    })),
    metadata: { source: 'Lingivo-v51.html#CHATS', kind: 'interactive-roleplay', sourceData: world },
  });
});

function vocabularyPack(id, title, level, order, words = [], metadata = {}) {
  return { schemaVersion: 1, type: 'vocabulary-pack', id, title, level, order, words, metadata: { source: 'Lingivo-v51.html', ...metadata } };
}

const vocabFiles = [];
vocabFiles.push(vocabularyPack('v51-course-dictionary', 'قاموس الكورس الأساسي', 'A1', 1,
  Object.entries(W).map(([key, value], index) => ({
    id: `v51-word-${key}`, english: value[0], translation: value[1],
    ...(value[2] ? { emoji: value[2] } : {}),
    ...(value[3] ? { pronunciation: { ipa: value[3] } } : {}),
    metadata: { sourceKey: key, sourceOrder: index },
  })),
  { sourceSection: 'W', sourceData: W }));

vocabFiles.push(vocabularyPack('v51-grammar-rules', 'قواعد سريعة', 'A1', 2, [], {
  kind: 'grammar', rules: GR.map((rule, index) => ({ id: `grammar-${index + 1}`, title: rule[0], body: rule[1], example: rule[2] })),
  sourceData: GR,
}));

Object.entries(PH).forEach(([category, entries], index) => {
  const id = `v51-phrases-${index + 1}`;
  vocabFiles.push(vocabularyPack(id, `عبارات: ${category}`, 'A1', 3 + index,
    entries.map(([english, translation], itemIndex) => ({
      id: `${id}-${itemIndex + 1}`, english, translation,
    })),
    { kind: 'phrases', category, sourceData: entries }));
});

vocabFiles.push(vocabularyPack('v51-irregular-verbs', 'أفعال شاذة', 'A2', 8, [], {
  kind: 'irregular-verbs',
  verbs: VB.split(';').map((row, index) => {
    const [base, past, participle, translation] = row.split('|');
    return { id: `verb-${index + 1}`, base, past, pastParticiple: participle, translation };
  }),
  sourceData: VB,
}));
vocabFiles.push(vocabularyPack('v51-idioms', 'تعابير يومية', 'B1', 9, [], {
  kind: 'idioms', idioms: ID.map(([english, translation], index) => ({ id: `idiom-${index + 1}`, english, translation })),
  sourceData: ID,
}));
vocabFiles.push(vocabularyPack('v51-alphabet', 'الأبجدية', 'A1', 10,
  AL.map(([letter, english], index) => ({ id: `letter-${letter}`, english, translation: letter, metadata: { sourceOrder: index } })),
  { sourceData: AL }));
vocabFiles.push(vocabularyPack('v51-numbers', 'الأرقام', 'A1', 11, [], {
  kind: 'numbers', numbers: NM, sourceData: NM,
}));
vocabFiles.push(vocabularyPack('v51-achievements', 'الإنجازات', 'A1', 12, [], {
  kind: 'achievements', achievements: ACHraw.map(([id, icon, title]) => ({ id, icon, title })),
  note: 'Runtime predicate functions are intentionally excluded; only static achievement content is extracted.',
  sourceData: ACHraw.map((row) => row.slice(0, 3)),
}));
vocabFiles.push(vocabularyPack('v51-motivation', 'اقتباسات التحفيز', 'A1', 13, [], {
  kind: 'motivation', quotes: QT, encouragement: SU, generalReplies: GEN,
  sourceData: { quotes: QT, encouragement: SU, generalReplies: GEN },
}));
vocabFiles.push(vocabularyPack('v51-placement-test', 'اختبار تحديد المستوى', 'A1', 14, [], {
  kind: 'placement-test',
  questions: placementQuestions.map(([prompt, options, correctIndex], index) => ({
    id: `placement-${index + 1}`, prompt, options: options.split('|'), correctIndex,
    correctAnswer: options.split('|')[correctIndex],
  })),
  sourceData: placementQuestions,
}));

vocabFiles.forEach((item) => writeJson(join(directories.vocabulary, `${item.id}.json`), item));

const catalogPath = join(ROOT, 'data/source/lingivo-v51/source-catalog.json');
writeJson(catalogPath, rawSource);

const counts = {
  words: Object.keys(W).length,
  coreLessons: L.length,
  extendedLessons: NU.length,
  lessons: lessons.length,
  coreExerciseRows: UX.reduce((sum, rows) => sum + rows.length, 0),
  extendedExerciseRows: NX.reduce((sum, rows) => sum + rows.length, 0),
  storiesBase: STORIESbase.length,
  storiesAdded: storyAdditions.length,
  stories: storyRows.length,
  dialoguesIMM: IMM.length,
  dialoguesND: ND.length,
  dialoguesN: N.length,
  dialoguesDaily: dailyRows.length,
  dialoguesImmersion: immersionRows.length,
  dialogues: dialogueRows.length,
  topics: TP.length,
  immersionWorlds: Object.keys(CHATS).length,
  grammarRules: GR.length,
  phraseCategories: Object.keys(PH).length,
  irregularVerbs: VB.split(';').length,
  idioms: ID.length,
  alphabet: AL.length,
  numbers: NM.length,
  achievements: ACHraw.length,
  placementQuestions: placementQuestions.length,
  vocabularyPacks: vocabFiles.length,
};
const expected = {
  words: 65, coreLessons: 13, extendedLessons: 12, lessons: 25,
  storiesBase: 11, storiesAdded: 19, stories: 30,
  dialoguesIMM: 9, dialoguesND: 20, dialoguesN: 5,
  dialoguesDaily: 16, dialoguesImmersion: 50, dialogues: 100,
  topics: 11, immersionWorlds: 56, grammarRules: 10, phraseCategories: 4,
  irregularVerbs: 24, idioms: 5, alphabet: 26, achievements: 13,
};
for (const [key, value] of Object.entries(expected)) {
  if (counts[key] !== value) throw new Error(`Source inventory mismatch for ${key}: expected ${value}, found ${counts[key]}`);
}

const outputFiles = Object.values(directories).reduce((sum, dir) => {
  return sum + readdirSync(dir).filter((name) => name.endsWith('.json')).length;
}, 0);

const report = {
  phase: 4,
  source: { file: 'public/Lingivo-v51.html', gitBlobSha: blobSha, bytes: Buffer.byteLength(html) },
  counts,
  generatedFiles: outputFiles + 2,
  sourceStringCount: stringsIn(rawSource).length,
  notes: [
    'All static source arrays/objects are preserved in data/source/lingivo-v51/source-catalog.json.',
    'Original story, dialogue, lesson, question, and vocabulary rows are also retained under metadata.sourceData or metadata.rawRow.',
    'Exercise kinds are assigned by their fixed source row position (reading, fill, reply, vocabulary), not guessed from field count.',
    'The three course bands are derived from the source lesson title prefixes: Basic, Intermediate, Advanced.',
    'The first nine IMM dialogue records have no source level field; A1 is the schema-required fallback and is recorded in metadata by sourceKind.',
    'Achievement predicate functions are runtime behavior, not static content; their static id/icon/title values are retained.',
    'The source contains an empty STORY_PHOTOS map placeholder; no static story image URLs were supplied there.',
  ],
};
writeJson(join(ROOT, 'scripts/extraction-report.json'), report);
console.log(JSON.stringify(report, null, 2));
