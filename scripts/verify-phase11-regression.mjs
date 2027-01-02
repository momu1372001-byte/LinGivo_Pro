import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const readJson = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
const sourcePath = 'public/Lingivo-v51.html';
const source = readFileSync(join(root, sourcePath));
const expectedBlob = 'ba988599b094d9c22c65daeed22fd15316a1e312';
const actualBlob = createHash('sha1')
  .update(Buffer.from(`blob ${source.length}\0`))
  .update(source)
  .digest('hex');
assert.equal(actualBlob, expectedBlob, 'Approved v51 source must remain byte-for-byte unchanged');

// Immersion chat completion mirrors v51: the +20 completion bonus is lifetime XP,
// while the daily XP counter receives only per-answer XP and the lesson progress bonus.
const workspace = readFileSync(join(root, 'src/features/workspace/FeatureWorkspace.tsx'), 'utf8');
const finishStart = workspace.indexOf('const finish = (completed: RoleplaySession)');
const finishEnd = workspace.indexOf('const deliverBotReply', finishStart);
assert.ok(finishStart >= 0 && finishEnd > finishStart, 'Immersion roleplay completion handler must remain inspectable');
const finishHandler = workspace.slice(finishStart, finishEnd);
assert.match(finishHandler, /if \(user\?\.id\) void claimDialogueReward\(\)/,
  'Authenticated dialogue rewards must be granted by the trusted server path');
assert.match(finishHandler, /xp:\s*\(typeof state\.xp === 'number' \? state\.xp : 0\) \+ \(user\?\.id \? 0 : completed\.xp \+ 20 \+ progressBonus\)/,
  'Guest lifetime XP must retain the source +20 completion bonus without minting authenticated client XP');
assert.match(finishHandler, /today:\s*todayBase \+ \(user\?\.id \? 0 : completed\.xp \+ progressBonus\)/,
  'Daily XP must exclude the source +20 lifetime-only completion bonus and authenticated browser reward writes');
assert.doesNotMatch(finishHandler, /today:\s*todayBase \+ completed\.xp \+ 20/,
  'The lifetime-only completion bonus must not inflate daily XP');

// Immersion must use the shared platform adapters rather than browser-only speech APIs,
// so the same roleplay flows can use Capacitor-native TTS and speech recognition.
const immersionStart = workspace.indexOf('function ImmersionRoleplayView');
const immersionEnd = workspace.indexOf('function DialogueView', immersionStart);
assert.ok(immersionStart >= 0 && immersionEnd > immersionStart, 'Immersion runtime must remain inspectable');
const immersionRuntime = workspace.slice(immersionStart, immersionEnd);
assert.match(immersionRuntime, /audioService\.play\(/,
  'Immersion roleplay and lesson playback must use the cross-platform audio service');
assert.match(immersionRuntime, /speechService\.startRecognition\(/,
  'Immersion microphone input must use the cross-platform speech service');
assert.doesNotMatch(immersionRuntime, /window\.speechSynthesis|SpeechRecognition/,
  'Immersion must not bypass native adapters with browser-only speech APIs');
 
// Practice, progress, rewards, and achievements must use persisted v51/user state
// and must not create replacement learning content.
assert.match(workspace, /const VOCABULARY_REVIEW_KEY = \(\) => getLearnerStorageKeys\(\)\.review/,
  'Spaced vocabulary review must use the active learner-scoped versioned persistence key');
assert.match(workspace, /loadVocabularyReviewStates\(wordIds, 'v51'\)/,
  'Signed-in review sessions must load the learner-owned v51 schedule from Supabase');
assert.match(workspace, /applyVocabularyReview\(word\.id, 'v51', grade, pending\.operationId\)/,
  'Signed-in review grades must be applied through the idempotent v51 database RPC');
assert.match(workspace, /\[\[0,'نسيت'/,
  'The v51 review UI must expose the four source-compatible review grades');
assert.match(workspace, /nextReviewAt: due/,
  'Guest review assessments must persist the v51-calculated next-review date');
assert.match(workspace, /const VOCABULARY_REVIEW_V51_KEY/,
  'Guest v51 review state must be stored separately from the incompatible legacy scheduler');
assert.match(workspace, /else if \(progress < 5\) \{\s*\/\/ Guest mode retains the source v51 local five-coin completion reward\.\s*addLessonCoins\(5\);/,
  'Guest source dialogue completion keeps its five-coin reward without granting it locally to authenticated accounts');
assert.match(workspace, /completeV51Content\('dialogue', 'lesson:' \+ dialogue\.id/,
  'Authenticated regular dialogue completion must use the trusted server reward endpoint');
assert.match(workspace, /function ProgressView\(\{ registry, lessonProgress \}/,
  'Progress must be rendered from the active content registry and v51 state');
assert.match(workspace, /function RewardsView\(\)/,
  'Rewards must display persisted user balances rather than static placeholders');
assert.match(workspace, /function AchievementsView\(\{ data, registry, lessonProgress \}/,
  'Achievements must be evaluated from the source-defined achievement list');
assert.match(workspace, /const unsupported = new Set\(\['cw3', 'sp10'\]\)/,
  'Only achievements without trusted backend signals must remain explicitly unverified');
assert.match(workspace, /loadTrustedAchievements\(user\.id\)/,
  'Signed-in achievement status must be loaded from the trusted user achievement ledger');
assert.match(workspace, /function readHe1\(\)/,
  'Progress and rewards must share the existing v51 local state record');
assert.match(workspace, /function SourceLessonPracticeView\(\{ lesson, onBack, onComplete \}/,
  'Unit practice must have a dedicated source-backed exercise view');
assert.match(workspace, /step\.type === 'exercises' \|\| step\.type === 'review'/,
  'Unit practice must consume only exercise and review rows already present in lesson JSON');
assert.match(workspace, /exercise\.audio && <div className=/,
  'Source-backed listening exercises must expose their stored audio asset when present');
assert.match(workspace, /unitPractice && scopedLesson \? <SourceLessonPracticeView/,
  'The learning path practice node must open its selected lesson exercises');
assert.match(workspace, /unitReview && scopedLesson \? <PracticeView/,
  'The learning path review node must open spaced review for that lesson vocabulary');
assert.match(workspace, /function completeSourcePathNode\(lesson: LessonContent, nodeOffset: number/,
  'Completing a unit practice or review must advance the matching v51 learning-path node');
assert.match(workspace, /boundedSession onComplete=\{\(\) => \{ completeSourcePathNode\(scopedLesson, 2\)/,
  'Unit review must finish as a bounded session before unlocking the next path node');

const appShell = readFileSync(join(root, 'src/app/AppShell.tsx'), 'utf8');
assert.match(appShell, /lessonProgress=\{lessonProgress\}/,
  'The progress page must receive the same synchronized lesson results used by the lesson browser');
assert.match(appShell, /const lessonProgressKey = user\?\.id \?/, 
  'The progress page must read the signed-in user-specific progress record when available');


const report = readJson('scripts/extraction-report.json');
const catalog = readJson('data/source/lingivo-v51/source-catalog.json');
assert.equal(report.source.gitBlobSha, expectedBlob, 'Extraction report must point to approved v51');
assert.equal(report.source.bytes, source.length, 'Extraction report byte count must match v51');
assert.equal(catalog.source.gitBlobSha, expectedBlob, 'Lossless source catalog must point to approved v51');

const expected = {
  words: 65, coreLessons: 13, extendedLessons: 12, lessons: 25,
  coreExerciseRows: 52, extendedExerciseRows: 48,
  storiesBase: 11, storiesAdded: 19, stories: 30,
  dialoguesIMM: 9, dialoguesND: 20, dialoguesN: 5,
  dialoguesDaily: 16, dialoguesImmersion: 50, dialogues: 100, topics: 11, immersionWorlds: 56,
  grammarRules: 10, phraseCategories: 4, irregularVerbs: 24,
  idioms: 5, alphabet: 26, numbers: 28, achievements: 13,
  placementQuestions: 10, vocabularyPacks: 13,
};
for (const [key, value] of Object.entries(expected)) {
  assert.equal(report.counts[key], value, `Unexpected extracted source count: ${key}`);
}
assert.equal(report.generatedFiles, 229, 'Generated content file baseline changed; review the diff intentionally');
assert.equal(report.sourceStringCount, 6874, 'Source string baseline changed; review the diff intentionally');

const requiredCatalogCounts = [
  ['dictionary', Object.keys(catalog.dictionary ?? {}).length, 65],
  ['stories', catalog.stories?.length, 30],
  ['lessons.core', catalog.lessons?.core?.length, 13],
  ['lessons.extended', catalog.lessons?.extended?.length, 12],
  ['dialogues.core', catalog.dialogues?.core?.length, 9],
  ['dialogues.extended', catalog.dialogues?.extended?.length, 20],
  ['dialogues.intermediate', catalog.dialogues?.intermediate?.length, 5],
  ['dialogues.daily', catalog.dialogues?.daily?.length, 16],
  ['dialogues.immersion', catalog.dialogues?.immersion?.length, 50],
  ['dialogueLookups.topics', catalog.dialogueLookups?.topics?.length, 11],
  ['immersionWorlds', Object.keys(catalog.immersionWorlds ?? {}).length, 56],
  ['vocabulary.grammar', catalog.vocabulary?.grammar?.length, 10],
  ['vocabulary.phrases', Object.keys(catalog.vocabulary?.phrases ?? {}).length, 4],
  ['vocabulary.idioms', catalog.vocabulary?.idioms?.length, 5],
  ['vocabulary.alphabet', catalog.vocabulary?.alphabet?.length, 26],
  ['vocabulary.numbers', catalog.vocabulary?.numbers?.length, 28],
  ['placementQuestions', catalog.placementQuestions?.length, 10],
];
for (const [name, actual, expected] of requiredCatalogCounts) {
  assert.equal(actual, expected, `Source catalog count changed or section missing: ${name}`);
}

const dialogueDirectory = 'src/content/dialogues/v51';
const roleplayFiles = readdirSync(join(root, dialogueDirectory))
  .filter((name) => name.startsWith('immersion-') && name.endsWith('.json')).sort();
assert.equal(roleplayFiles.length, 56, 'Every source CHATS world must have an independent JSON file');
const roleplayIds = new Set();
for (const fileName of roleplayFiles) {
  const world = readJson(join(dialogueDirectory, fileName));
  assert.equal(world.type, 'dialogue', fileName);
  assert.equal(world.metadata?.kind, 'interactive-roleplay', fileName);
  assert.ok(world.id.startsWith('immersion-'), fileName);
  assert.ok(!roleplayIds.has(world.id), `Duplicate roleplay world id: ${world.id}`);
  roleplayIds.add(world.id);
  const sourceData = world.metadata?.sourceData;
  assert.ok(sourceData && typeof sourceData === 'object', `Missing sourceData: ${fileName}`);
  assert.ok(Array.isArray(sourceData.T) && sourceData.T.length > 0, `Missing turns: ${fileName}`);
  assert.ok(Array.isArray(sourceData.end) && typeof sourceData.end[0] === 'string' && typeof sourceData.end[1] === 'string', `Missing completion text: ${fileName}`);
  assert.equal(world.lines.length, sourceData.T.length, `Turn/line count mismatch: ${fileName}`);
  for (const [index, turn] of sourceData.T.entries()) {
    assert.ok(Array.isArray(turn) && typeof turn[0] === 'string' && typeof turn[1] === 'string', `Malformed prompt/translation: ${fileName} turn ${index + 1}`);
    assert.ok(Array.isArray(turn[2]) && turn[2].length > 0, `Missing suggestions: ${fileName} turn ${index + 1}`);
    assert.ok(Array.isArray(turn[3]), `Missing response patterns: ${fileName} turn ${index + 1}`);
    assert.equal(world.lines[index].english, turn[0], `Prompt changed during extraction: ${fileName} turn ${index + 1}`);
    assert.equal(world.lines[index].translation, turn[1], `Translation changed during extraction: ${fileName} turn ${index + 1}`);
  }
}

const catalogTopics = catalog.dialogueLookups?.topics ?? [];
assert.equal(catalogTopics.length, 11, 'The approved v51 topic catalog must retain all eleven topics, including My Day');
const regularDialogueFiles = readdirSync(join(root, dialogueDirectory))
  .filter((name) => name.endsWith('.json') && !name.startsWith('immersion-'));
let topicTaggedCount = 0;
for (const fileName of regularDialogueFiles) {
  const dialogue = readJson(join(dialogueDirectory, fileName));
  const meta = dialogue.metadata ?? {};
  if (typeof meta.topicIndex !== 'number') continue;
  topicTaggedCount++;
  const topic = catalogTopics[meta.topicIndex];
  assert.ok(topic, `Unknown source topic index in ${fileName}`);
  assert.equal(meta.topic, topic[0], `Topic name mismatch: ${fileName}`);
  assert.equal(meta.topicEmoji, topic[1], `Topic emoji mismatch: ${fileName}`);
  assert.equal(meta.topicColor, topic[2], `Topic color mismatch: ${fileName}`);
  assert.equal(meta.topicBackground, topic[3], `Topic background mismatch: ${fileName}`);
}
assert.equal(topicTaggedCount, 100, 'All source-topic and My Day dialogues must retain their topic presentation metadata');

function countJsonFiles(directory) {
  let count = 0;
  for (const entry of readdirSync(join(root, directory))) {
    const path = join(root, directory, entry);
    if (statSync(path).isDirectory()) count += countJsonFiles(relative(root, path));
    else if (entry.endsWith('.json')) count++;
  }
  return count;
}
const contentDirectories = [
  'src/content/units/v51',
  'src/content/lessons/v51',
  'src/content/stories/v51',
  'src/content/dialogues/v51',
  'src/content/vocabulary/v51',
];
const generatedContentFiles = contentDirectories.reduce((sum, directory) => sum + countJsonFiles(directory), 0);
const generatedJsonArtifacts = generatedContentFiles + 2; // source-catalog.json and extraction-report.json are generated alongside content JSON.
assert.equal(generatedJsonArtifacts, report.generatedFiles, 'Generated JSON artifacts do not match the extraction report');

const learnHome = readFileSync(join(root, 'src/features/learning/V51LearnHome.tsx'), 'utf8');
assert.match(learnHome, /loadTrustedEconomyBalance\(user\.id\)/,
  'Authenticated learning-home coin balance must come from the trusted server ledger');
assert.match(learnHome, /if \(!user\?\.id && game\.wd !== today\)/,
  'The browser may award the daily-word coin bonus only in guest mode');
assert.match(learnHome, /registry\.units\.length/,
  'The learning-home course shortcut must reflect the actual registered unit count');
assert.match(learnHome, /completedPathNodes = Math\.min\(totalPathNodes, Math\.max\(0, Math\.floor\(game\.p\)\)\)/,
  'Learning-path progress must be bounded by the actual source lesson count');
assert.match(learnHome, /role="progressbar"/,
  'Learning-path progress must expose accessible progress semantics');
assert.match(learnHome, /onNavigate\('learning', \{ lessonId: lesson\.id, sourceNodeIndex: String\(nodeIndexGlobal\), sourceMode: node\.mode \}\)/,
  'Every Learn path node must open its selected lesson in the Learn lesson player with its source mode');

const lessonExperience = readFileSync(join(root, 'src/features/learning/LessonExperience.tsx'), 'utf8');
assert.match(lessonExperience, /localStorage\.setItem\(draftKey/,
  'Lesson step, answer, and operation state must be durably checkpointed for resume');
assert.match(lessonExperience, /localStorage\.removeItem\(draftKey\)/,
  'A lesson draft must be cleared only after the completion handler succeeds');
assert.match(lessonExperience, /draft\?\.operationId/,
  'Lesson retry must retain its idempotency operation id across reloads');
assert.match(lessonExperience, /value\.stepIndex.*lesson\.steps\.length/,
  'Restored lesson step indexes must be bounded by the current lesson definition');
assert.match(lessonExperience, /value\.exerciseIndex.*exerciseCount/,
  'Restored exercise indexes must be bounded by the current step exercise count');
assert.match(lessonExperience, /function createLessonOperationId\(\)/,
  'Lesson attempts must retain a supported idempotency ID fallback');
assert.match(lessonExperience, /answerNeedsText/,
  'Non-choice exercise types must expose a writable answer control');
assert.match(lessonExperience, /AudioActionButton/,
  'Listening activities must use the shared cross-platform audio control');
assert.match(lessonExperience, /isWordOrder && wordTokens.length > 0/,
  'Arrange and ordering activities must expose interactive word tiles');
assert.match(lessonExperience, /const usedUp = selectedCount >= availableCount/,
  'Word-order tiles must not allow selecting a token more times than it exists in the choices');
assert.match(lessonExperience, /disabled=\{checked \|\| usedUp\}/,
  'Already-used word-order tokens must be disabled until the learner clears the sequence');
assert.match(lessonExperience, /exerciseLabels/,
  'Exercise types must expose their correct activity labels');
assert.match(lessonExperience, /v51-lesson-stage/,
  'The lesson player must use its reference-aligned visual stage');
assert.match(lessonExperience, /speechService\.startRecognition\(/,
  'Speaking exercises must use the existing cross-platform speech recognition service');
assert.match(lessonExperience, /exercise\.type === 'speaking'/,
  'Speaking exercises must expose a dedicated microphone interaction');
assert.match(lessonExperience, /metadata\?\.pairs/,
  'Matching exercises must render validated source-defined left/right pairs');
assert.match(lessonExperience, /chooseMatchRight/,
  'Matching exercises must support interactive pair selection');
assert.match(lessonExperience, /buildReferencePracticeExercises/,
  'Reference practice activities must be generated from the existing lesson source data');
assert.match(lessonExperience, /const sentenceTypes = \['tbuild', 'sc', 'ec', 'cloze', 'build', 'listen'\]/,
  'The Learn lesson engine must preserve the v51 mk2 sentence exercise rotation');
assert.match(lessonExperience, /const passes = Math\.max\(1, Math\.min\(\(mode === 'practice' \? 3 : 2\) \+ sourceIndex/,
  'Learn, practice and review sessions must use the source mode and unit-level question count rules');
assert.match(lessonExperience, /sourceMode\s*\?\s*Math\.min\(totalActivities, exerciseIndex \+ 1\)/,
  'A Learn path session must progress through one continuous source exercise sequence');
assert.match(lessonExperience, /sourceLessons: LessonContent\[\]/,
  'The activity generator must receive the shared lesson catalog for real distractors');
assert.match(lessonExperience, /const trustedAnswers = Object\.fromEntries\(exercises\.map/,
  'Only the trusted source exercise IDs may be submitted to the authenticated completion endpoint');
assert.match(lessonExperience, /v51-lesson-word-screen/,
  'Vocabulary and sentence learning cards must use the single-activity reference layout');
assert.match(lessonExperience, /visualOptions/,
  'Image-choice activities must be populated from source vocabulary artwork');
assert.match(lessonExperience, /v51-image-choice-emoji/,
  'Image-choice activities must expose their visual answer cards');
assert.match(readFileSync(join(root, 'src/app/AppShell.tsx'), 'utf8'),
  /sourceLessons=\{registry\.lessons\}/,
  'The Learn lesson player must receive the current content registry rather than hardcoded distractors');
assert.match(readFileSync(join(root, 'src/app/AppShell.tsx'), 'utf8'),
  /sourceMode=\{location\.params\.sourceMode === 'practice' \|\| location\.params\.sourceMode === 'review' \|\| location\.params\.sourceMode === 'learn' \? location\.params\.sourceMode : undefined\}/,
  'The selected Learn path node mode must reach the lesson session engine');
const learningStyles = readFileSync(join(root, 'src/index.css'), 'utf8');
assert.match(learningStyles, /\.v51-learn-status/,
  'The learning landing page must use the screenshot-aligned status strip');
assert.match(learningStyles, /\.v51-learn-path-line/,
  'The learning map must render its curved route connector');
assert.match(learningStyles, /\.v51-match-tile/,
  'Matching exercise tiles must use the reference lesson visual system');
assert.match(learningStyles, /\.v51-speech-button/,
  'Speaking exercise microphone controls must use the lesson visual system');

assert.match(lessonExperience, /draft\?\.responses/,
  'Lesson answers must be restored when the learner resumes an interrupted lesson');
assert.match(lessonExperience, /draftKey: string/,
  'Lesson drafts must be explicitly scoped by the caller');
assert.match(readFileSync(join(root, 'src/app/AppShell.tsx'), 'utf8'),
  /lingivo\.lesson-draft\.v1\.\$\{userId \? encodeURIComponent\(userId\) : 'guest'\}/,
  'Lesson drafts must be isolated between guest and authenticated learner accounts');

console.log('Phase 11 source-integrity and extraction-regression checks passed.');
console.log(`Verified ${generatedContentFiles} content JSON files (+ 2 extraction metadata artifacts) against the approved v51 baseline.`);
