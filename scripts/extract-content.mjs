/**
 * Phase 4 extractor: parses educational data constants out of
 * public/Lingivo-v51.html (text-level parsing, no eval of app code) and
 * writes JSON files into src/content/{units,lessons,stories,dialogues,vocabulary}.
 *
 * Fidelity rules: original strings, ids and ordering are preserved verbatim.
 * Everything the extractor cannot represent is reported, never silently dropped.
 *
 * Usage: node scripts/extract-content.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'public', 'Lingivo-v51.html');
const OUT = {
  units: join(ROOT, 'src', 'content', 'units'),
  lessons: join(ROOT, 'src', 'content', 'lessons'),
  stories: join(ROOT, 'src', 'content', 'stories'),
  dialogues: join(ROOT, 'src', 'content', 'dialogues'),
  vocabulary: join(ROOT, 'src', 'content', 'vocabulary'),
};

const html = readFileSync(SRC, 'utf8');
const lines = html.split('\n');
const report = {
  extracted: {}, warnings: [], unrepresented: [], counts: {},
};

function lineOf(pattern) {
  const i = lines.findIndex((l) => l.includes(pattern));
  if (i < 0) throw new Error(`pattern not found: ${pattern}`);
  return i;
}

/** Extract a JS array/object literal starting at line index start (0-based),
 * col offset, by bracket matching while respecting strings. */
function extractLiteral(startLine, startCol) {
  let depth = 0, inStr = null, esc = false, end = -1, endCol = -1;
  outer: for (let li = startLine; li < lines.length; li++) {
    const line = lines[li];
    for (let ci = li === startLine ? startCol : 0; ci < line.length; ci++) {
      const ch = line[ci];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === inStr) inStr = null;
      } else if (ch === "'" || ch === '"' || ch === '`') {
        inStr = ch;
      } else if (ch === '[' || ch === '{' || ch === '(') {
        depth++;
      } else if (ch === ']' || ch === '}' || ch === ')') {
        depth--;
        if (depth === 0) { end = li; endCol = ci; break outer; }
      }
    }
  }
  if (end < 0) throw new Error(`literal starting at line ${startLine + 1} never closes`);
  let text = lines[startLine].slice(startCol) ;
  if (end === startLine) text = lines[startLine].slice(startCol, endCol + 1);
  else text = lines[startLine].slice(startCol) + '\n' + lines.slice(startLine + 1, end).join('\n') + '\n' + lines[end].slice(0, endCol + 1);
  return text;
}

/** Locate `const NAME=` and return the full literal text starting at the
 * first [ or { after the equals sign. */
function constLiteral(name) {
  const li = lineOf(`const ${name}=`);
  const line = lines[li];
  const eq = line.indexOf(`const ${name}=`) + `const ${name}=`.length;
  // skip to first bracket
  let col = eq;
  while (col < line.length && !'[{'.includes(line[col])) col++;
  if (col >= line.length) throw new Error(`const ${name}: literal does not start on its declaration line`);
  return extractLiteral(li, col);
}

/** Evaluate a literal that is pure JSON-ish data. We convert unquoted keys,
 * single quotes and trailing commas to strict JSON, then JSON.parse.
 * Returns the parsed value. Throws with context on failure. */
function parseDataLiteral(literalText, label) {
  const json = toStrictJson(literalText, label);
  try {
    return JSON.parse(json);
  } catch (e) {
    throw new Error(`failed to parse ${label}: ${e.message}\n--- snippet ---\n${json.slice(0, 600)}`);
  }
}

/** Convert a JS data literal to strict JSON. Handles: single-quoted strings,
 * unquoted property keys, trailing commas, template literals without ${}. */
function toStrictJson(src, label) {
  let out = '';
  let i = 0;
  const n = src.length;
  let inS = null; // ' " `
  while (i < n) {
    const ch = src[i];
    if (inS) {
      if (ch === '\\') { out += src[i] + src[i + 1]; i += 2; continue; }
      if (ch === inS) {
        if (inS === '`') { out += '"'; inS = null; i++; continue; }
        out += '"'; inS = null; i++; continue;
      }
      if (inS === "'" && ch === '"') { out += '\\"'; i++; continue; }
      if (inS === '"' && ch === "'") { out += "'"; i++; continue; }
      if (inS === '`' && ch === "'") { out += "'"; i++; continue; }
      if (inS === '`' && ch === '"') { out += '\\"'; i++; continue; }
      out += ch; i++; continue;
    }
    if (ch === "'" || ch === '"') { inS = ch; out += '"'; i++; continue; }
    if (ch === '`') { inS = '`'; out += '"'; i++; continue; }
    if (ch === '/' && src[i + 1] === '/') { // line comment
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2; continue;
    }
    // unquoted key: [start,":"]
    if (ch === ',' || ch === '{' || ch === '[' || ch === '\n' || ch === ' ' || ch === '\t' || ch === ':') {
      // lookahead for identifier followed by ':'
      if (ch !== ':') {
        let j = i;
        while (j < n && (src[j] === ',' || src[j] === '{' || src[j] === '[' || src[j] === '\n' || src[j] === ' ' || src[j] === '\t')) j++;
        let k = j;
        while (k < n && /[A-Za-z_$][A-Za-z0-9_$]*/.test(src[k] + (/[A-Za-z0-9_$]/.test(src[k + 1] || '') ? '' : ''))) {
          if (!/[A-Za-z_$]/.test(src[k])) break;
          let m = k;
          while (m < n && /[A-Za-z0-9_$]/.test(src[m])) m++;
          // word matched src[k..m)
          const word = src.slice(k, m);
          let q = m;
          while (q < n && (src[q] === ' ' || src[q] === '\n' || src[q] === '\t')) q++;
          if (word && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(word) && src[q] === ':' && !/^(true|false|null|undefined)$/.test(word)) {
            out += src.slice(i, k) + '"' + word + '"';
            i = k; continue;
          }
          k = m;
          if (k === j) break;
          while (k < n && /[A-Za-z0-9_$]/.test(src[k])) k++;
          if (k <= j) break;
        }
      }
      out += ch; i++; continue;
    }
    out += ch; i++;
  }
  // trailing commas
  out = out.replace(/,(\s*[}\]])/g, '$1');
  return out;
}

// ---------------------------------------------------------------------------
// 1. W — core word dictionary (used by lessons L)
// ---------------------------------------------------------------------------
const wLiteral = constLiteral('W');
const W = parseDataLiteral(wLiteral, 'W');
const wordEntries = Object.entries(W); // [key, [en, ar, emoji, ipa]]
report.counts.words = wordEntries.length;

// ---------------------------------------------------------------------------
// 2. L — 13 core lessons + NU — 12 extended lessons (concatenated at runtime)
// ---------------------------------------------------------------------------
const L = parseDataLiteral(constLiteral('L'), 'L');
report.counts.coreLessons = L.length;

const nuLiteral = constLiteral('NU');
const NU = parseDataLiteral(nuLiteral, 'NU');
report.counts.extendedLessons = NU.length;

// The appended alternate sentences (line 330): literal after L's close.
// It is an IIFE-free array literal `.forEach(([i,s])=>L[i].s.push(s))`.
const extraSentMatch = lines[lineOf('.forEach(([i,s])=>L[i].s.push(s))')] || '';
const EXTRA_S = [];
{
  const li = lineOf('.forEach(([i,s])=>L[i].s.push(s))');
  const line = lines[li];
  const arrStart = line.indexOf('[[2,[');
  if (arrStart >= 0) {
    let depth = 0, inStr = null, esc = false, end = -1, endCol = -1;
    for (let ci = arrStart; ci < line.length; ci++) {
      const ch = line[ci];
      if (inStr) {
        if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === inStr) inStr = null;
      } else if (ch === "'" || ch === '"') { inStr = ch; }
      else if (ch === '[') depth++;
      else if (ch === ']') { depth--; if (depth === 0) { end = ci; break; } }
    }
    if (end > 0) {
      const arrText = line.slice(arrStart, end + 1);
      const arr = parseDataLiteral(arrText, 'extra sentences');
      for (const [idx, sentence] of arr) {
        EXTRA_S.push({ lessonIndex: idx, sentence });
        const target = L[idx];
        if (target) target.s.push(sentence);
        else report.unrepresented.push(`extra sentence for lesson index ${idx} — no such lesson`);
      }
    } else {
      report.warnings.push('extra-sentence array bracket matching failed');
    }
  } else {
    report.warnings.push('extra-sentence array not found');
  }
}
report.counts.extraSentences = EXTRA_S.length;

// NU lessons have word strings 'key|ar|emoji|ipa' and sentence pages; convert
// them to the same shape as L. Words were injected into W at runtime with the
// same keys; we register them into W so lessons reference real entries.
for (const u of NU) {
  u.w = u[2].map((x) => {
    const [k, ar, em, ip] = x.split('|');
    if (!W[k]) W[k] = [k, ar, em, ip];
    return k;
  });
  u.s = u[3].map((p) => [p[0], p[1], p[0].replace(/[.,!?;:"]/g, '').split(' ').filter(Boolean), []]);
  u.t = u[0]; u.a = u[1];
}
// Recompute distractors for NU lessons exactly as the source does:
{
  const tk = (e) => e.replace(/[.,!?;:"]/g, '').split(' ').filter(Boolean);
  for (const u of NU) {
    const ss = u.s;
    ss.forEach((s, i) => {
      const o = new Set(s[2]);
      s[3] = [...new Set(ss.filter((_, j) => j !== i).flatMap((y) => y[2]))]
        .filter((w) => !o.has(w) && w[0] === w[0].toLowerCase())
        .slice(0, 2);
    });
  }
}

const ALL_LESSONS = [...L, ...NU];
report.counts.lessonsTotal = ALL_LESSONS.length;

// Levels by index (matching source level-picker breakpoints 0/4/13/19):
// 0–12 A1 (core), 13–18 A2 (Intermediate), 19–24 B1 (Advanced).
const lessonLevel = (i) => (i < 13 ? 'A1' : i < 19 ? 'A2' : 'B1');

// ---------------------------------------------------------------------------
// 3. UX + NX — per-lesson exercise question rows (pipe format)
// ---------------------------------------------------------------------------
const UX = parseDataLiteral(constLiteral('UX'), 'UX');
const NX = parseDataLiteral(constLiteral('NX'), 'NX');
report.counts.uxCore = UX.length;
report.counts.uxExtended = NX.length;

// UX question row formats (4 kinds, one row per kind, in fixed order):
//  A reading:  'passage|translation|question|opt1;opt2;opt3|correctIndex'
//  B fill:     'sentence with ___|opt1;opt2;opt3|correctIndex|hint'
//  C reply:    'question|opt1;opt2;opt3|correctIndex'
//  D vocab:    'sentence or word ___|opt1;opt2;opt3|correctIndex|hint'
// We classify per row: if it has exactly 5 fields and field 3 has ';' → reading.
function parseUxRow(row, lessonIdx, rowIdx) {
  const parts = row.split('|');
  const kind = parts.length === 5 && !parts[4].includes(';') && /^\d+$/.test(parts[4].trim()) && parts[3].includes(';') && parts[0].length > 60 ? 'reading'
    : parts.length === 5 ? 'fill'
    : parts.length === 4 ? 'reply'
    : parts.length === 3 ? 'vocab' : `unknown(${parts.length})`;
  if (kind.startsWith('unknown')) {
    report.unrepresented.push(`UX lesson ${lessonIdx} row ${rowIdx}: unrecognized format with ${parts.length} fields: ${row.slice(0, 80)}`);
    return null;
  }
  let prompt, translation, question, options, correct, hint;
  if (kind === 'reading') {
    [prompt, translation, question, options, correct] = parts;
  } else if (kind === 'fill' || kind === 'vocab') {
    [prompt, options, correct, hint] = parts;
  } else {
    [prompt, options, correct] = parts;
  }
  const opts = options.split(';');
  const ansIdx = parseInt(correct, 10);
  return {
    kind, prompt, translation, question,
    options: opts,
    correctIndex: ansIdx,
    correctAnswer: opts[ansIdx],
    hint,
  };
}

const uxParsed = [...UX, ...NX].map((rows, li) => ({
  lessonIndex: li,
  questions: rows.map((r, ri) => parseUxRow(r, li, ri)),
}));

// ---------------------------------------------------------------------------
// 4. Stories
// ---------------------------------------------------------------------------
const STORIES = parseDataLiteral(constLiteral('STORIES'), 'STORIES');
report.counts.stories = STORIES.length;
for (const s of STORIES) {
  if (s.pr) report.counts.premiumStories = (report.counts.premiumStories || 0) + 1;
}

// ---------------------------------------------------------------------------
// 5. Dialogues: IMM (9) + ND (20) + N (3) + D line-blocks (~18)
// ---------------------------------------------------------------------------
const IMM = parseDataLiteral(constLiteral('IMM'), 'IMM');
const NDrows = parseDataLiteral(constLiteral('ND'), 'ND');
const Nrows = parseDataLiteral(constLiteral('N'), 'N');
report.counts.dialoguesIMM = IMM.length;
report.counts.dialoguesND = NDrows.length;
report.counts.dialoguesN = Nrows.length;

// ND rows: [id, t, e, l, speaker, speakerEmoji, d: [[en,ar],...]]
for (const r of NDrows) {
  IMM.push({ id: r[0], t: r[1], e: r[2], l: r[3], d: r[6] });
}
// N rows: [id, t, e, l, tpm, speaker, emoji, d]
for (const r of Nrows) {
  if (IMM.some((d) => d.id === r[0])) continue;
  IMM.push({ id: r[0], t: r[1], e: r[2], l: r[3], d: r[7] });
}

// D block (line 4902 & 4968): parse rows and append. Two D template literals
// exist in the file; both are processed the same way. Detect them by looking
// for `D.split('\n')` consumers and matching backtick literals above them.
function extractBacktickBlocks(consumerPattern) {
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes(consumerPattern)) continue;
    // search upward for the nearest `const D=\`...` declaration
    for (let j = i; j >= 0; j--) {
      const dl = lines[j].indexOf('const D=`');
      if (dl >= 0) {
        const startCol = dl + 'const D=`'.length;
        let endCol = -1;
        for (let c = startCol; c < lines[j].length; c++) {
          if (lines[j][c] === '\\') { c++; continue; }
          if (lines[j][c] === '`') { endCol = c; break; }
        }
        if (endCol > 0) blocks.push(lines[j].slice(startCol, endCol));
        break;
      }
    }
  }
  return [...new Set(blocks)];
}

const dBlocks = extractBacktickBlocks("D.split('\\n')");
report.counts.dBlocks = dBlocks.length;
// Only dialogs referenced from the D blocks are appended when not already in IMM.
const dRowsAll = [];
for (const block of dBlocks) {
  for (const row of block.split('\n')) {
    const a = row.split('|');
    if (!a[0] || !/^d\d+/.test(a[0])) continue;
    dRowsAll.push(a);
  }
}
report.counts.dRows = dRowsAll.length;
// Deduplicate by id, keeping first occurrence (runtime: later rows skipped).
const seenDialogIds = new Set(IMM.map((d) => d.id));
let dAdded = 0;
for (const a of dRowsAll) {
  if (seenDialogIds.has(a[0])) continue;
  seenDialogIds.add(a[0]);
  // two row layouts:
  //  block 1 (4902): id|t|e|l|speaker|emoji|line=en|ar|...
  //  block 2 (4968): id|t|ar|e|l|order|speaker|emoji|line=en|ar|...
  let id, t, e, l, d, o;
  if (a.length >= 7 && a[5].includes('=')) {
    id = a[0]; t = a[1]; e = a[2]; l = a[3]; d = a.slice(6).map((s) => s.split('='));
  } else if (a.length >= 9 && a[8] !== undefined && a[8].includes('=')) {
    id = a[0]; t = a[1]; e = a[3]; l = a[4]; o = +a[5]; d = a.slice(8).map((s) => s.split('=')); 
  } else {
    report.unrepresented.push(`dialogue row ${a[0]}: unrecognized layout (${a.length} fields)`);
    continue;
  }
  IMM.push({ id, t, e, l, d, o });
  dAdded++;
}
report.counts.dialoguesFromD = dAdded;
report.counts.dialoguesTotal = IMM.length;

// LR — dialogue speakers
const LR = parseDataLiteral(constLiteral('LR'), 'LR');
// TPM — dialogue → topic mapping
const TPM = parseDataLiteral(constLiteral('TPM'), 'TPM');
// TP — topics
const TP = parseDataLiteral(constLiteral('TP'), 'TP');
// LVN — level display names
const LVN = parseDataLiteral(constLiteral('LVN'), 'LVN');
// CHATS — immersion chat worlds
const CHATS = parseDataLiteral(constLiteral('CHATS'), 'CHATS');
report.counts.chatWorlds = Object.keys(CHATS).length;
// GR, PH, VB, ID, AL, NM, QT, SU, GEN, ACH
const GR = parseDataLiteral(constLiteral('GR'), 'GR');
const PH = parseDataLiteral(constLiteral('PH'), 'PH');
const VB = parseDataLiteral(constLiteral('VB'), 'VB');
const ID = parseDataLiteral(constLiteral('ID'), 'ID');
const AL = parseDataLiteral(constLiteral('AL'), 'AL');
const NM = parseDataLiteral(constLiteral('NM'), 'NM');
const QT = parseDataLiteral(constLiteral('QT'), 'QT');
const SU = parseDataLiteral(constLiteral('SU'), 'SU');
const GEN = parseDataLiteral(constLiteral('GEN'), 'GEN');
const ACH = parseDataLiteral(constLiteral('ACH'), 'ACH').map((a) => ({ id: a[0], icon: a[1], title: a[2] }));

// Placement test questions (X2 module, line 5001)
const placementLine = lines.findIndex((l) => l.trim().startsWith('const Q=[["I ___ from Egypt.'));
if (placementLine >= 0) {
  const start = lines[placementLine].indexOf('[');
  let depth = 0, end = -1;
  for (let c = start; c < lines[placementLine].length; c++) {
    const ch = lines[placementLine][c];
    if (ch === '[') depth++;
    else if (ch === ']') { depth--; if (depth === 0) { end = c; break; } }
  }
  const Q = parseDataLiteral(lines[placementLine].slice(start, end + 1), 'Q');
  report.counts.placementQuestions = Q.length;
  writeJson(join(OUT.vocabulary, 'placement-test.json'), {
    schemaVersion: 1,
    type: 'vocabulary-pack',
    id: 'placement-test',
    title: 'اختبار تحديد المستوى',
    level: 'A1',
    order: 0,
    words: [],
    metadata: {
      kind: 'placement-test',
      source: 'Lingivo-v51.html#placement-Q',
      questions: Q.map(([prompt, opts, correct], i) => ({
        id: `pt-${String(i + 1).padStart(2, '0')}`,
        prompt,
        options: opts.split('|'),
        correctIndex: correct,
        correctAnswer: opts.split('|')[correct],
      })),
    },
  });
} else {
  report.warnings.push('placement test Q not found');
}

// ---------------------------------------------------------------------------
// Emit JSON files
// ---------------------------------------------------------------------------

function writeJson(path, data) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, 2, undefined) + '\n', 'utf8');
}

// 5a. Units: 5 level groups as units, one per level segment of the course.
// The course's own "units" (Unit 4..13, Intermediate 1..6, Advanced 1..6) are
// the lessons themselves in L; the level bands are the natural unit grouping.
const levelBands = [
  { level: 'A1', order: 1, title: 'Beginner units', ar: 'وحدات المبتدئ' },
  { level: 'A2', order: 2, title: 'Intermediate units', ar: 'وحدات المتوسط' },
  { level: 'B1', order: 3, title: 'Advanced units', ar: 'وحدات المتقدم' },
];
for (const band of levelBands) {
  writeJson(join(OUT.units, `unit-${band.level.toLowerCase()}.json`), {
    schemaVersion: 1,
    type: 'unit',
    id: `unit-${band.level.toLowerCase()}`,
    title: band.title,
    description: band.ar,
    level: band.level,
    order: band.order,
    icon: { type: 'emoji', value: '🎓' },
    metadata: { source: 'Lingivo-v51.html', arabicTitle: band.ar },
  });
}

// 5b. Lessons: one lesson JSON per L/NU entry with steps:
//   vocabulary (from L.w + W), sentences (L.s), exercises (UX rows).
const UX_BY_LESSON = new Map(uxParsed.map((u) => [u.lessonIndex, u.questions.filter(Boolean)]));
function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
ALL_LESSONS.forEach((les, i) => {
  const level = lessonLevel(i);
  const lessonId = `lesson-${String(i + 1).padStart(2, '0')}`;
  const steps = [];
  // vocabulary step
  const words = les.w.map((k, wi) => {
    const entry = W[k] || [k, '', '', ''];
    if (!W[k]) report.unrepresented.push(`lesson ${i}: word key "${k}" not found in W`);
    return {
      id: `${lessonId}-w${String(wi + 1).padStart(2, '0')}`,
      english: entry[0],
      translation: entry[1],
      pronunciation: entry[3] ? { ipa: entry[3] } : undefined,
      emoji: entry[2] || undefined,
    };
  });
  if (words.length) steps.push({ id: `${lessonId}-vocab`, type: 'vocabulary', items: words });
  // sentences step
  const sentences = les.s.map((s, si) => ({
    id: `${lessonId}-s${String(si + 1).padStart(2, '0')}`,
    english: s[0],
    translation: s[1],
    metadata: { buildWords: s[2], distractors: s[3] },
  }));
  if (sentences.length) steps.push({ id: `${lessonId}-sentences`, type: 'sentences', items: sentences });
  // exercises step from UX rows
  const ux = UX_BY_LESSON.get(i) || [];
  const exercises = ux.map((q, qi) => ({
    id: `${lessonId}-ex${String(qi + 1).padStart(2, '0')}`,
    type: 'multiple-choice',
    prompt: q.kind === 'reading' ? q.question : q.prompt,
    answer: q.correctAnswer,
    options: q.options,
    hint: q.hint,
    metadata: {
      uxKind: q.kind,
      passage: q.kind === 'reading' ? q.prompt : undefined,
      passageTranslation: q.kind === 'reading' ? q.translation : undefined,
    },
  }));
  if (exercises.length) steps.push({ id: `${lessonId}-exercises`, type: 'exercises', items: exercises });

  writeJson(join(OUT.lessons, `${lessonId}.json`), {
    schemaVersion: 1,
    type: 'lesson',
    id: lessonId,
    title: les.t,
    description: les.a,
    unitId: `unit-${level.toLowerCase()}`,
    level,
    order: i + 1,
    steps,
    metadata: {
      source: 'Lingivo-v51.html',
      arabicTitle: les.a,
      lessonIndex: i,
    },
  });
});

// 5c. Stories: one file per story (30 stories).
STORIES.forEach((s, i) => {
  writeJson(join(OUT.stories, `${s.id}.json`), {
    schemaVersion: 1,
    type: 'story',
    id: s.id,
    title: s.t,
    level: s.l,
    order: i + 1,
    premium: s.pr === 1 || s.pr === true,
    pages: s.p.map((p, pi) => ({
      id: `${s.id}-p${String(pi + 1).padStart(2, '0')}`,
      text: p[0],
      translation: p[1],
    })),
    metadata: {
      source: 'Lingivo-v51.html',
      emoji: s.e,
      color: s.c,
      category: s.g,
    },
  });
});

// 5d. Dialogues: one file per dialogue (IMM after merging ND/N/D).
IMM.forEach((d, i) => {
  const speaker = LR[d.id] || ['Partner', '🙂'];
  writeJson(join(OUT.dialogues, `${d.id}.json`), {
    schemaVersion: 1,
    type: 'dialogue',
    id: d.id,
    title: d.t,
    level: d.l || 'A1',
    order: d.o ?? i + 1,
    lines: d.d.map((ln, li) => ({
      id: `${d.id}-l${String(li + 1).padStart(2, '0')}`,
      speaker: speaker[0],
      english: ln[0],
      translation: ln[1],
    })),
    metadata: {
      source: 'Lingivo-v51.html',
      emoji: d.e,
      speakerEmoji: speaker[1],
      topic: TPM[d.id] !== undefined ? TP[TPM[d.id]]?.[0] : undefined,
      arabicTitle: d.ar,
      displayOrder: d.o,
    },
  });
});

// 5e. Vocabulary packs: course dictionary, grammar, phrases, verbs, idioms,
// alphabet, numbers, achievements, quotes, encouragement, general replies.
writeJson(join(OUT.vocabulary, 'course-dictionary.json'), {
  schemaVersion: 1,
  type: 'vocabulary-pack',
  id: 'course-dictionary',
  title: 'قاموس الكورس الأساسي',
  level: 'A1',
  order: 1,
  words: wordEntries.map(([key, v], i) => ({
    id: `w-${key}`,
    english: v[0],
    translation: v[1],
    pronunciation: v[3] ? { ipa: v[3] } : undefined,
    emoji: v[2] || undefined,
    metadata: { key, order: i },
  })),
  metadata: { source: 'Lingivo-v51.html#W' },
});

writeJson(join(OUT.vocabulary, 'grammar-rules.json'), {
  schemaVersion: 1, type: 'vocabulary-pack', id: 'grammar-rules',
  title: 'قواعد سريعة', level: 'A1', order: 2, words: [],
  metadata: {
    source: 'Lingivo-v51.html#GR',
    kind: 'grammar',
    rules: GR.map((g, i) => ({ id: `gr-${i + 1}`, title: g[0], body: g[1], examples: g[2] })),
  },
});

for (const [title, list] of Object.entries(PH)) {
  // one pack per phrase category, id from a stable slug
  const phId = `phrases-${slug(title).replace(/[^a-z0-9-]/g, '')}`;
  writeJson(join(OUT.vocabulary, `${phId}.json`), {
    schemaVersion: 1, type: 'vocabulary-pack', id: phId,
    title: `عبارات: ${title}`, level: 'A1', order: 3,
    words: list.map(([en, ar], i) => ({
      id: `${phId}-${i + 1}`,
      english: en,
      translation: ar,
    })),
    metadata: { source: 'Lingivo-v51.html#PH', category: title },
  });
}

writeJson(join(OUT.vocabulary, 'irregular-verbs.json'), {
  schemaVersion: 1, type: 'vocabulary-pack', id: 'irregular-verbs',
  title: 'أفعال شاذة', level: 'A2', order: 4, words: [],
  metadata: {
    source: 'Lingivo-v51.html#VB',
    kind: 'irregular-verbs',
    verbs: VB.split(';').map((v, i) => {
      const [base, past, pp, ar] = v.split('|');
      return { id: `vb-${i + 1}`, base, past, pastParticiple: pp, translation: ar };
    }),
  },
});

writeJson(join(OUT.vocabulary, 'idioms.json'), {
  schemaVersion: 1, type: 'vocabulary-pack', id: 'idioms',
  title: 'تعابير يومية', level: 'B1', order: 5, words: [],
  metadata: {
    source: 'Lingivo-v51.html#ID',
    kind: 'idioms',
    idioms: ID.map(([en, ar], i) => ({ id: `id-${i + 1}`, english: en, translation: ar })),
  },
});

writeJson(join(OUT.vocabulary, 'alphabet.json'), {
  schemaVersion: 1, type: 'vocabulary-pack', id: 'alphabet',
  title: 'الأبجدية', level: 'A1', order: 6, words: AL.map(([letter, word], i) => ({
    id: `al-${letter}`, english: word, translation: letter,
    metadata: { letter, order: i },
  })),
  metadata: { source: 'Lingivo-v51.html#AL' },
});

writeJson(join(OUT.vocabulary, 'numbers.json'), {
  schemaVersion: 1, type: 'vocabulary-pack', id: 'numbers',
  title: 'الأرقام', level: 'A1', order: 7,
  words: NM.map((n, i) => ({ id: `nm-${i + 1}`, english: n, translation: String(i + 1) })),
  metadata: { source: 'Lingivo-v51.html#NM' },
});

writeJson(join(OUT.vocabulary, 'achievements-catalog.json'), {
  schemaVersion: 1, type: 'vocabulary-pack', id: 'achievements-catalog',
  title: 'الإنجازات', level: 'A1', order: 8, words: [],
  metadata: {
    source: 'Lingivo-v51.html#ACH',
    kind: 'achievements',
    achievements: ACH,
  },
});

writeJson(join(OUT.vocabulary, 'motivation.json'), {
  schemaVersion: 1, type: 'vocabulary-pack', id: 'motivation',
  title: 'اقتباسات التحفيز', level: 'A1', order: 9, words: [],
  metadata: {
    source: 'Lingivo-v51.html#QT,SU,GEN',
    kind: 'motivation',
    quotes: QT,
    encouragement: SU,
    generalReplies: GEN,
  },
});

// 5f. CHATS (immersion worlds) — these are runtime interaction scripts rather
// than static content; the extractor reports them so the Phase 5 lesson engine
// can adopt them without distorting their role-play logic.
writeJson(join(OUT.dialogues, 'immersion-worlds.json'), {
  schemaVersion: 1,
  type: 'dialogue',
  id: 'immersion-worlds',
  title: 'عوالم الانغماس (بيانات تفاعلية)',
  level: 'A1',
  order: 0,
  lines: Object.entries(CHATS).flatMap(([key, c]) =>
    c.T.map((turn, ti) => ({
      id: `${key}-t${String(ti + 1).padStart(2, '0')}`,
      speaker: c.n,
      english: turn[0],
      translation: turn[1],
    }))
  ),
  metadata: {
    source: 'Lingivo-v51.html#CHATS',
    kind: 'immersion-worlds',
    worlds: Object.fromEntries(
      Object.entries(CHATS).map(([key, c]) => [
        key,
        {
          id: key,
          name: c.n,
          emoji: c.e,
          premium: c.p,
          title: c.t,
          description: c.d,
          color: c.c,
          end: c.end,
          turns: c.T.map((t, i) => ({
            id: `${key}-t${i + 1}`,
            question: t[0],
            questionTranslation: t[1],
            choices: t[2],
            keywordReplies: t[3],
          })),
        },
      ])
    ),
  },
});

// ---------------------------------------------------------------------------
// Audit: re-read written files and compare against extracted source values.
// ---------------------------------------------------------------------------
import { readdirSync } from 'node:fs';

function collectStrings(node, acc = []) {
  if (typeof node === 'string') acc.push(node);
  else if (Array.isArray(node)) node.forEach((x) => collectStrings(x, acc));
  else if (node && typeof node === 'object') Object.values(node).forEach((x) => collectStrings(x, acc));
  return acc;
}

const audit = { missing: [], duplicateIds: [], checkedFiles: 0, stringChecks: 0 };

// Every source sentence/text string should appear in the emitted JSON corpus.
const allEmitted = [];
for (const dir of Object.values(OUT)) {
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    audit.checkedFiles++;
    const data = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    collectStrings(data, allEmitted);
  }
}
const emittedBlob = allEmitted.join('\u0000');

const sourceStrings = [
  ...wordEntries.map(([, v]) => v[0]),
  ...wordEntries.map(([, v]) => v[1]),
  ...ALL_LESSONS.flatMap((l) => l.s.map((s) => s[0])),
  ...ALL_LESSONS.flatMap((l) => l.s.map((s) => s[1])),
  ...STORIES.flatMap((s) => s.p.map((p) => p[0])),
  ...STORIES.flatMap((s) => s.p.map((p) => p[1])),
  ...IMM.flatMap((d) => d.d.map((ln) => ln[0])),
  ...IMM.flatMap((d) => d.d.map((ln) => ln[1])),
  ...[...UX, ...NX].flat(),
  ...GR.flatMap((g) => [g[0], g[1], g[2]]),
  ...Object.values(PH).flat().map((p) => p[0]),
  ...Object.values(PH).flat().map((p) => p[1]),
  ...ID.map((x) => x[0]),
  ...ID.map((x) => x[1]),
  ...VB.split(';').map((v) => v.split('|')[0]),
  ...QT, ...SU, ...GEN,
  ...NM,
  ...AL.map((x) => x[0]),
];
for (const s of sourceStrings) {
  audit.stringChecks++;
  if (!emittedBlob.includes(s)) audit.missing.push(s);
}

// duplicate ids across emitted entity files
const idReg = /^(lesson|story|unit)-/;
const seen = new Map();
for (const [key, dir] of Object.entries(OUT)) {
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const data = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    const id = data.id;
    const k = `${key}:${id}`;
    if (seen.has(k)) audit.duplicateIds.push(`${k} also in ${seen.get(k)}/${f}`);
    else seen.set(k, `${dir}/${f}`);
  }
}

report.audit = {
  checkedFiles: audit.checkedFiles,
  stringChecks: audit.stringChecks,
  missingStrings: audit.missing,
  missingCount: audit.missing.length,
  duplicateIds: audit.duplicateIds,
};

writeFileSync(join(ROOT, 'scripts', 'extraction-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(report.counts, null, 2));
console.log(`audit: ${report.audit.stringChecks} strings checked, ${report.audit.missingCount} missing`);
if (report.unrepresented.length) console.log(`unrepresented: ${report.unrepresented.length}`);
