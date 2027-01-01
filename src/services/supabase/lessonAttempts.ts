import { getSupabaseClient } from './client';

export interface TrustedLessonAttemptResult {
  attempt: {
    id: string;
    lesson_id: string;
    score: number;
    correct_count: number;
    question_count: number;
    duration_seconds: number;
    already_saved: boolean;
  };
}

export async function submitTrustedLessonAttempt(
  lessonId: string,
  answers: Record<string, string>,
  durationSeconds: number,
  operationId: string,
): Promise<TrustedLessonAttemptResult> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured for authenticated lesson verification.');
  const payload = {
    lesson_id: lessonId,
    content_revision: 'v51',
    operation_id: operationId,
    duration_seconds: Math.max(0, Math.min(86400, Math.round(durationSeconds))),
    answers: Object.entries(answers).map(([questionId, answer]) => ({
      question_id: questionId,
      answer,
    })),
  };
  const { data, error } = await client.functions.invoke<TrustedLessonAttemptResult>(
    'lingivo-lesson-completion',
    { body: payload },
  );
  if (error) throw error;
  if (!data?.attempt || data.attempt.lesson_id !== lessonId) {
    throw new Error('The server returned an invalid lesson verification response.');
  }
  return data;
}
