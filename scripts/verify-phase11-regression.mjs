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
  dialoguesDaily: 16, dialoguesImmersion: 50, dialogues: 100,
  grammarRules: 10, phraseCategories: 4, irregularVerbs: 24,
  idioms: 5, alphabet: 26, numbers: 28, achievements: 13,
  placementQuestions: 10, vocabularyPacks: 13,
};
for (const [key, value] of Object.entries(expected)) {
  assert.equal(report.counts[key], value, `Unexpected extracted source count: ${key}`);
}
assert.equal(report.generatedFiles, 176, 'Generated content file baseline changed; review the diff intentionally');
assert.equal(report.sourceStringCount, 4012, 'Source string baseline changed; review the diff intentionally');

const requiredCatalogArrays = [
  ['dictionary', catalog.dictionary, 65],
  ['stories', catalog.stories, 30],
  ['lessons.core', catalog.lessons?.core, 13],
  ['lessons.extended', catalog.lessons?.extended, 12],
  ['dialogues.core', catalog.dialogues?.core, 9],
  ['dialogues.extended', catalog.dialogues?.extended, 20],
  ['dialogues.intermediate', catalog.dialogues?.intermediate, 5],
  ['dialogues.daily', catalog.dialogues?.daily, 16],
  ['dialogues.immersion', catalog.dialogues?.immersion, 50],
];
for (const [name, value, length] of requiredCatalogArrays) {
  assert.ok(Array.isArray(value), `Source catalog section missing: ${name}`);
  assert.equal(value.length, length, `Source catalog count changed: ${name}`);
}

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
assert.equal(generatedContentFiles, report.generatedFiles, 'Generated JSON files do not match the extraction report');

console.log('Phase 11 source-integrity and extraction-regression checks passed.');
console.log(`Verified ${generatedContentFiles} generated JSON files against the approved v51 baseline.`);
