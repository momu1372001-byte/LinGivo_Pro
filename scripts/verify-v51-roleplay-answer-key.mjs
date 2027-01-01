import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const sourceDirectory = join(root, 'src/content/dialogues/v51');
const partFiles = Array.from({ length: 7 }, (_, index) =>
  join(root, `supabase/functions/_shared/v51RoleplayAnswerKey${index + 1}.ts`),
);
const actual = {};
for (const file of partFiles) {
  const source = readFileSync(file, 'utf8');
  const assignment = source.indexOf('=');
  const suffix = source.lastIndexOf(' as const;');
  assert.ok(assignment >= 0 && suffix > assignment, `Invalid roleplay answer-key file: ${file}`);
  const parsed = JSON.parse(source.slice(assignment + 1, suffix).trim());
  for (const [dialogueId, value] of Object.entries(parsed)) {
    assert.ok(!actual[dialogueId], `Duplicate roleplay answer key: ${dialogueId}`);
    actual[dialogueId] = value;
  }
}

const expected = {};
for (const filename of readdirSync(sourceDirectory).filter((name) => name.startsWith('immersion-') && name.endsWith('.json'))) {
  const dialogue = JSON.parse(readFileSync(join(sourceDirectory, filename), 'utf8'));
  const turns = dialogue.metadata?.sourceData?.T;
  if (!Array.isArray(turns)) continue;
  expected[dialogue.id] = {
    turns: turns.map((turn) => Array.isArray(turn) && Array.isArray(turn[3])
      ? turn[3].map((entry) => String(entry[0]))
      : []),
  };
}

assert.deepEqual(actual, expected, 'Server-side roleplay answer keys must exactly match the published v51 dialogue patterns.');
console.log(`Verified server-side roleplay patterns for ${Object.keys(actual).length} v51 dialogues.`);
