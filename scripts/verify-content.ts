/**
 * Phase 3 verification harness (run with node --experimental-strip-types).
 * Exercises: parse failure, unknown type, missing fields, duplicate ids,
 * orphan lessons with/without unit metadata, ordering, media references,
 * schema-version handling, and full registry resolution.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAndValidate, validateEntity } from '../src/content/schemas/validate.ts';
import { createRegistry, registerFile, resolveRegistry, unitsByLevel } from '../src/content/manifest/registry.ts';
import { parseContentManifest, isSafeManifestPath } from '../src/content/manifest/manifest.ts';
import type { ContentFile, LessonContent } from '../src/content/schemas/types.ts';
import unitFamily from '../src/content/units/__test__/unit-family.json' with { type: 'json' };
import unitSchool from '../src/content/units/__test__/unit-school.json' with { type: 'json' };
import lessonFamily01 from '../src/content/lessons/__test__/lesson-family-01.json' with { type: 'json' };
import lessonFamily02 from '../src/content/lessons/__test__/lesson-family-02.json' with { type: 'json' };
import lessonSchool01 from '../src/content/lessons/__test__/lesson-school-01.json' with { type: 'json' };
import lessonOrphanInvalid from '../src/content/lessons/__test__/lesson-orphan-invalid.json' with { type: 'json' };
import story from '../src/content/stories/__test__/story-01.json' with { type: 'json' };
import dialogue from '../src/content/dialogues/__test__/dialogue-01.json' with { type: 'json' };
import vocabPack from '../src/content/vocabulary/__test__/pack-animals.json' with { type: 'json' };
import brokenNoId from '../src/content/lessons/__test__/broken-missing-id.json' with { type: 'json' };
import brokenNoLevel from '../src/content/units/__test__/broken-missing-level.json' with { type: 'json' };

let passed = 0;
function ok(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ok - ${name}`);
}


console.log('validation:');

ok('valid lesson passes with zero issues', () => {
  const { entity, issues } = validateEntity(lessonFamily01, 'lesson-family-01.json');
  assert.equal(issues.length, 0);
  assert.equal(entity?.type, 'lesson');
});

ok('valid unit passes with zero issues', () => {
  const { entity, issues } = validateEntity(unitFamily, 'unit-family.json');
  assert.equal(issues.length, 0);
  assert.equal(entity?.type, 'unit');
});

ok('lesson missing id reports MISSING_FIELD and no entity', () => {
  const { entity, issues } = validateEntity(brokenNoId, 'broken-missing-id.json');
  assert.equal(entity, undefined);
  assert.ok(issues.some((i) => i.code === 'MISSING_FIELD' && i.field === 'id'));
});

ok('unit missing level reports INVALID_FIELD', () => {
  const { entity, issues } = validateEntity(brokenNoLevel, 'broken-missing-level.json');
  assert.equal(entity, undefined);
  assert.ok(issues.some((i) => i.code === 'INVALID_FIELD' && i.field === 'level'));
});

ok('invalid JSON string reports PARSE_FAILED without throwing', () => {
  const { entity, issues } = parseAndValidate('{not json', 'bad.json');
  assert.equal(entity, undefined);
  assert.equal(issues[0].code, 'PARSE_FAILED');
});

ok('unknown content type reports UNKNOWN_TYPE', () => {
  const { issues } = validateEntity({ type: 'podcast', id: 'x' }, 'x.json');
  assert.equal(issues[0].code, 'UNKNOWN_TYPE');
});

ok('unsupported schemaVersion is reported and blocks acceptance', () => {
  const bad = { ...unitFamily, schemaVersion: 99 };
  const { entity, issues } = validateEntity(bad, 'unit.json');
  assert.ok(issues.some((i) => i.code === 'SCHEMA_VERSION_UNSUPPORTED'));
  assert.equal(entity, undefined);
});

ok('future exercise type is retained for forward compatibility', () => {
  const bad = { ...lessonFamily01, steps: lessonFamily01.steps.map((s: LessonContent['steps'][number]) => {
    if (s.type !== 'exercises') return s;
    const items = (s as { items: Array<Record<string, unknown>> }).items;
    return { ...s, items: [{ ...items[0], type: 'telepathy' }] };
  }) };
  const { entity, issues } = validateEntity(bad, 'lesson.json');
  assert.equal(issues.length, 0);
  const exerciseStep = (entity as LessonContent).steps.find((s) => s.type === 'exercises') as { items: Array<{ type: string }> } | undefined;
  assert.equal(exerciseStep?.items[0].type, 'telepathy');
});

ok('bad media reference shape is flagged', () => {
  const bad = { ...unitFamily, icon: { href: 'x' } };
  const { issues } = validateEntity(bad, 'unit.json');
  assert.ok(issues.some((i) => i.code === 'INVALID_FIELD' && i.field === 'unit.icon'));
});

ok('valid story, dialogue, vocabulary-pack validate cleanly', () => {
  for (const [name, raw] of [['story', story], ['dialogue', dialogue], ['vocab', vocabPack]] as const) {
    const { entity, issues } = validateEntity(raw, name);
    assert.equal(issues.length, 0, name);
    assert.ok(entity, name);
  }
});

console.log('registry:');

function buildRegistry(): ReturnType<typeof createRegistry> {
  const registry = createRegistry();
  for (const f of [unitFamily, unitSchool, lessonFamily01, lessonFamily02, lessonSchool01] as ContentFile[]) {
    registerFile(registry, { file: f, sourceRef: f.id });
  }
  resolveRegistry(registry);
  return registry;
}

ok('Scenario A: lessons attach to existing unit and are ordered', () => {
  const registry = buildRegistry();
  const family = registry.units.find((n) => n.unit.id === 'unit-test-family');
  assert.equal(family?.lessons.length, 2);
  assert.deepEqual(family.lessons.map((l) => l.id), ['lesson-test-family-01', 'lesson-test-family-02']);
});

ok('Scenario B (metadata supplied): missing unit created from lesson-supplied info', () => {
  const registry = createRegistry();
  registerFile(registry, { file: lessonSchool01 as ContentFile, sourceRef: 's1' });
  resolveRegistry(registry, {
    'unit-test-school': { title: 'School', level: 'A1', order: 2 },
  });
  assert.equal(registry.units.length, 1);
  assert.equal(registry.units[0].unit.title, 'School');
  assert.equal(registry.lessons.length, 1);
});

ok('Scenario B (no metadata): clear error, no silent unit, lesson skipped', () => {
  const registry = createRegistry();
  registerFile(registry, { file: lessonOrphanInvalid as ContentFile, sourceRef: 'orphan' });
  resolveRegistry(registry);
  assert.equal(registry.units.length, 0);
  assert.equal(registry.lessons.length, 0);
  assert.ok(registry.issues.some((i) => i.code === 'MISSING_RELATION' && i.entityRef === 'lesson-test-orphan-02'));
});

ok('Scenario C: units grouped by level and sorted by order', () => {
  const registry = buildRegistry();
  const grouped = unitsByLevel(registry);
  assert.deepEqual(grouped['A1'].map((n) => n.unit.id), ['unit-test-family', 'unit-test-school']);
});

ok('duplicate unit id is reported and second registration ignored', () => {
  const registry = createRegistry();
  registerFile(registry, { file: unitFamily as ContentFile, sourceRef: 'a' });
  registerFile(registry, { file: unitFamily as ContentFile, sourceRef: 'b' });
  resolveRegistry(registry);
  assert.equal(registry.units.length, 1);
  assert.ok(registry.issues.some((i) => i.code === 'DUPLICATE_ID'));
});

ok('duplicate lesson order inside a unit is reported', () => {
  const registry = createRegistry();
  const dup = { ...lessonFamily02, order: 1 };
  registerFile(registry, { file: unitFamily as ContentFile, sourceRef: 'u' });
  registerFile(registry, { file: lessonFamily01 as ContentFile, sourceRef: 'l1' });
  registerFile(registry, { file: dup as ContentFile, sourceRef: 'l2' });
  resolveRegistry(registry);
  assert.ok(registry.issues.some((i) => i.code === 'INVALID_FIELD' && i.field === 'order'));
});

ok('story, dialogue and vocabulary-pack are collected in their own collections', () => {
  const registry = createRegistry();
  for (const f of [story, dialogue, vocabPack] as ContentFile[]) {
    registerFile(registry, { file: f, sourceRef: f.id });
  }
  resolveRegistry(registry);
  assert.equal(registry.stories.length, 1);
  assert.equal(registry.dialogues.length, 1);
  assert.equal(registry.vocabulary.length, 1);
});

ok('future content extension via metadata bag survives validation', () => {
  const extended = { ...lessonFamily01, metadata: { fixture: true, aiHints: { focus: 'listening' } } };
  const { entity, issues } = validateEntity(extended, 'ext.json');
  assert.equal(issues.length, 0);
  assert.equal((entity as LessonContent).metadata?.aiHints?.focus, 'listening');
});



ok('versioned manifest accepts legacy string paths and rich entries', () => {
  const { manifest, errors } = parseContentManifest({
    schemaVersion: 1,
    files: ['units/family.json', { path: 'lessons/family-01.json', id: 'lesson-family-01', type: 'lesson', order: 1 }],
  });
  assert.equal(errors.length, 0);
  assert.equal(manifest?.files.length, 2);
  assert.equal(manifest?.files[1].id, 'lesson-family-01');
});

ok('manifest rejects absolute and traversal paths', () => {
  assert.equal(isSafeManifestPath('../private.json'), false);
  assert.equal(isSafeManifestPath('/private.json'), false);
  assert.equal(isSafeManifestPath('https://example.com/file.json'), false);
  assert.equal(isSafeManifestPath('lessons/valid.json'), true);
});

ok('lesson metadata.unit automatically creates a missing unit', () => {
  const lesson = {
    ...lessonOrphanInvalid,
    metadata: { unit: { title: 'Generated Unit', level: 'A1', order: 7, description: 'Created from lesson metadata' } },
  } as ContentFile;
  const registry = createRegistry();
  registerFile(registry, { file: lesson, sourceRef: 'metadata-unit-test' });
  resolveRegistry(registry);
  assert.equal(registry.units.length, 1);
  assert.equal(registry.units[0].unit.title, 'Generated Unit');
  assert.equal(registry.units[0].lessons[0].id, lesson.id);
});

ok('global duplicate IDs across entity types are rejected', () => {
  const registry = createRegistry();
  registerFile(registry, { file: unitFamily as ContentFile, sourceRef: 'unit' });
  const duplicateLesson = { ...lessonFamily01, id: unitFamily.id } as ContentFile;
  registerFile(registry, { file: duplicateLesson, sourceRef: 'lesson' });
  assert.equal(registry.lessons.length, 0);
  assert.ok(registry.issues.some((item) => item.code === 'DUPLICATE_ID'));
});

ok('media lesson steps and empty vocabulary collections validate', () => {
  const videoLesson = {
    ...lessonFamily01,
    steps: [{ id: 'watch', type: 'video', title: 'Watch', media: { type: 'url', value: '/media/lesson.mp4', mimeType: 'video/mp4' } }],
  };
  assert.equal(validateEntity(videoLesson, 'video-lesson.json').issues.length, 0);
  const stringImageLesson = { ...lessonFamily01, steps: [{ id: 'image', type: 'image', media: '/media/family.png' }] };
  assert.equal(validateEntity(stringImageLesson, 'string-media.json').issues.length, 0);
  const emptyPack = { ...vocabPack, words: [] };
  assert.equal(validateEntity(emptyPack, 'empty-pack.json').issues.length, 0);
});

ok('all v51-generated JSON entities validate and have globally unique IDs', () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const collections = ['units', 'lessons', 'stories', 'dialogues', 'vocabulary'];
  const counts: Record<string, number> = {};
  const ids = new Set<string>();
  let total = 0;

  for (const collection of collections) {
    const directory = join(root, 'src', 'content', collection, 'v51');
    const files = readdirSync(directory).filter((name) => name.endsWith('.json')).sort();
    counts[collection] = files.length;
    for (const fileName of files) {
      const ref = join(directory, fileName);
      const raw = JSON.parse(readFileSync(ref, 'utf8')) as unknown;
      const { entity, issues } = validateEntity(raw, ref);
      assert.equal(issues.length, 0, `${collection}/${fileName}: ${JSON.stringify(issues)}`);
      assert.ok(entity, `${collection}/${fileName} did not produce an entity`);
      assert.ok(!ids.has(entity.id), `duplicate generated content id: ${entity.id}`);
      ids.add(entity.id);
      total++;
    }
  }

  assert.deepEqual(counts, {
    units: 3, lessons: 25, stories: 30, dialogues: 103, vocabulary: 13,
  });
  assert.equal(total, 174);

  const catalogPath = join(root, 'data', 'source', 'lingivo-v51', 'source-catalog.json');
  const catalog = JSON.parse(readFileSync(catalogPath, 'utf8')) as {
    source?: { gitBlobSha?: string };
  };
  assert.equal(catalog.source?.gitBlobSha, 'ba988599b094d9c22c65daeed22fd15316a1e312');
});

console.log(`\n${passed} checks passed`);
