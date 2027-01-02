import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { V51_LESSON_ANSWER_KEY } from '../supabase/functions/_shared/v51LessonAnswerKey.ts';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)), 'src/content/lessons/v51');
const files = (await readdir(root)).filter((name) => /^v51-lesson-\d+\.json$/.test(name)).sort();
const failures: string[] = [];
let questionCount = 0;

for (const file of files) {
  const lesson = JSON.parse(await readFile(resolve(root, file), 'utf8')) as {
    id: string;
    steps: Array<{ type: string; items?: Array<{ id: string; answer?: string }> }>;
  };
  const exercises = lesson.steps.flatMap((step) =>
    step.type === 'exercises' || step.type === 'review' ? step.items ?? [] : []
  );
  const key = V51_LESSON_ANSWER_KEY[lesson.id];
  if (!key) {
    failures.push(`${lesson.id}: missing server answer key`);
    continue;
  }
  const sourceIds = exercises.map((exercise) => exercise.id).sort();
  const keyIds = Object.keys(key).sort();
  if (JSON.stringify(sourceIds) !== JSON.stringify(keyIds)) {
    failures.push(`${lesson.id}: answer-key question ids do not match content`);
  }
  for (const exercise of exercises) {
    questionCount += 1;
    if (typeof exercise.answer !== 'string' || key[exercise.id] !== exercise.answer) {
      failures.push(`${lesson.id}/${exercise.id}: server answer differs from lesson source`);
    }
  }
}
if (files.length !== Object.keys(V51_LESSON_ANSWER_KEY).length) {
  failures.push('server answer-key lesson count does not match v51 lesson files');
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Verified server answer key against ${files.length} v51 lessons and ${questionCount} exercises.`);
}
