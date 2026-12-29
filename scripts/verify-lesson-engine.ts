import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ExerciseItem, LessonContent } from '../src/content/schemas/types.ts';
import {
  calculateLessonScore,
  collectLessonExercises,
  getLessonProgress,
  getLessonStepLabel,
  isExerciseCorrect,
  normalizeAnswer,
} from '../src/features/learning/lessonEngine.ts';

const samplePath = new URL('../src/content/lessons/v51/v51-lesson-01.json', import.meta.url);
const lesson = JSON.parse(readFileSync(fileURLToPath(samplePath), 'utf8')) as LessonContent;
let passed = 0;
function test(name: string, run: () => void): void {
  run();
  passed++;
  console.log(`ok - ${name}`);
}

test('answer normalization handles case, whitespace and punctuation', () => {
  assert.equal(normalizeAnswer('  HELLO,  WORLD! '), 'hello, world');
  assert.equal(normalizeAnswer('مرحبًا؟'), 'مرحبًا');
});

test('correct answer is accepted independent of letter case', () => {
  const exercise = { id: 'q1', type: 'multiple-choice', prompt: 'Greeting?', answer: 'Hello', options: ['Hello', 'Bye'], correctIndex: 0 } as ExerciseItem;
  assert.equal(isExerciseCorrect(exercise, 'hello'), true);
});

test('correctIndex remains a safe fallback when answer text differs', () => {
  const exercise = { id: 'q2', type: 'multiple-choice', prompt: 'Pick', answer: 'hello', options: ['Hi', 'Bye'], correctIndex: 0 } as ExerciseItem;
  assert.equal(isExerciseCorrect(exercise, 'Hi'), true);
});

test('incorrect and empty answers are rejected', () => {
  const exercise = { id: 'q3', type: 'fill-blank', prompt: 'I ___', answer: 'am', options: ['am', 'is'] } as ExerciseItem;
  assert.equal(isExerciseCorrect(exercise, 'is'), false);
  assert.equal(isExerciseCorrect(exercise, ''), false);
});

test('lesson exercise collection preserves the source order', () => {
  const exercises = collectLessonExercises(lesson);
  assert.equal(exercises.length, 4);
  assert.deepEqual(exercises.map((item) => item.type), ['reading', 'fill-blank', 'multiple-choice', 'multiple-choice']);
});

test('score counts only correct submitted answers', () => {
  const exercises = collectLessonExercises(lesson);
  const score = calculateLessonScore(exercises, {
    [exercises[0].id]: 'teacher',
    [exercises[1].id]: 'am',
    [exercises[2].id]: 'Thank you.',
    [exercises[3].id]: 'Hello',
  });
  assert.deepEqual(score, { correct: 3, total: 4, percentage: 75 });
});

test('empty exercise set has a completed neutral score', () => {
  assert.deepEqual(calculateLessonScore([], {}), { correct: 0, total: 0, percentage: 100 });
});

test('step progress is bounded and reaches 100 percent', () => {
  assert.equal(getLessonProgress(0, 3), 33);
  assert.equal(getLessonProgress(2, 3), 100);
  assert.equal(getLessonProgress(5, 0), 0);
});

test('step labels cover the core lesson sections', () => {
  assert.equal(getLessonStepLabel(lesson.steps[0]), 'المفردات');
  assert.equal(getLessonStepLabel(lesson.steps[1]), 'الجمل');
  assert.equal(getLessonStepLabel(lesson.steps[2]), 'التدريبات');
});

console.log(`\\n${passed} lesson engine checks passed`);
