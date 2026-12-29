import type { ExerciseItem, LessonContent, LessonStep } from '@/content/schemas/types';

export interface LessonScore {
  correct: number;
  total: number;
  percentage: number;
}

export function normalizeAnswer(value: string): string {
  return value
    .normalize('NFKC')
    .trim()
    .replace(/[.!?؟،,;:]+$/u, '')
    .replace(/\s+/gu, ' ')
    .toLocaleLowerCase();
}

export function isExerciseCorrect(exercise: ExerciseItem, response: string): boolean {
  const expected = normalizeAnswer(exercise.answer);
  const actual = normalizeAnswer(response);
  if (expected && actual === expected) return true;

  const indexedOption = exercise.correctIndex === undefined
    ? undefined
    : exercise.options?.[exercise.correctIndex];
  return Boolean(indexedOption && normalizeAnswer(indexedOption) === actual);
}

export function calculateLessonScore(
  exercises: ExerciseItem[],
  responses: Record<string, string>
): LessonScore {
  const total = exercises.length;
  const correct = exercises.reduce((count, exercise) => {
    const response = responses[exercise.id];
    return count + (response !== undefined && isExerciseCorrect(exercise, response) ? 1 : 0);
  }, 0);
  return { correct, total, percentage: total ? Math.round((correct / total) * 100) : 100 };
}

export function collectLessonExercises(lesson: LessonContent): ExerciseItem[] {
  return lesson.steps.flatMap((step) => (
    step.type === 'exercises' || step.type === 'review'
      ? step.items as ExerciseItem[]
      : []
  ));
}

export function getLessonStepLabel(step: LessonStep): string {
  switch (step.type) {
    case 'vocabulary': return 'المفردات';
    case 'sentences': return 'الجمل';
    case 'grammar': return 'القواعد';
    case 'exercises': return 'التدريبات';
    case 'review': return 'المراجعة';
    case 'audio': return 'استمع';
    case 'video': return 'شاهد';
    case 'image': return 'شاهد الصورة';
    default: return step.title ?? 'نشاط الدرس';
  }
}

export function getLessonProgress(stepIndex: number, stepCount: number): number {
  if (stepCount <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round(((stepIndex + 1) / stepCount) * 100)));
}
