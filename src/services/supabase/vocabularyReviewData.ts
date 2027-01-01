import { getSupabaseClient } from './client';

export type V51ReviewGrade = 0 | 1 | 2 | 3;

export interface VocabularyReviewState {
  user_id: string;
  word_id: string;
  content_revision: string;
  algorithm_version: string;
  repetitions: number;
  interval_days: number;
  ease_factor: number | null;
  next_review_at: string;
  last_reviewed_at: string | null;
  learning_step: 0 | 1;
  learning_step_minutes: 1 | 10;
  previous_interval_days: number;
  lapse_count: number;
  learning_active: boolean;
  updated_at: string;
  already_applied: boolean;
}

function isReviewState(value: unknown): value is VocabularyReviewState {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.user_id === 'string'
    && typeof row.word_id === 'string'
    && typeof row.content_revision === 'string'
    && typeof row.algorithm_version === 'string'
    && typeof row.repetitions === 'number'
    && typeof row.interval_days === 'number'
    && (row.ease_factor === null || typeof row.ease_factor === 'number')
    && typeof row.next_review_at === 'string'
    && (row.last_reviewed_at === null || typeof row.last_reviewed_at === 'string')
    && (row.learning_step === 0 || row.learning_step === 1)
    && (row.learning_step_minutes === 1 || row.learning_step_minutes === 10)
    && typeof row.previous_interval_days === 'number'
    && typeof row.lapse_count === 'number'
    && typeof row.learning_active === 'boolean'
    && typeof row.updated_at === 'string'
    && typeof row.already_applied === 'boolean';
}

/**
 * Applies the v51 SM-2 + learning-step schedule in one authenticated database
 * transaction. The database derives user_id from auth.uid(); the client cannot
 * supply an owner or directly write review events/state.
 */
export async function applyVocabularyReview(
  wordId: string,
  contentRevision: string,
  grade: V51ReviewGrade,
  operationId: string,
): Promise<VocabularyReviewState | null> {
  if (!wordId.trim() || !contentRevision.trim() || !operationId.trim()) {
    throw new Error('Word, content revision, and operation id are required.');
  }
  if (![0, 1, 2, 3].includes(grade)) {
    throw new Error('Unsupported v51 review grade.');
  }

  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client.rpc('apply_vocabulary_review', {
    p_word_id: wordId,
    p_content_revision: contentRevision,
    p_grade: grade,
    p_client_operation_id: operationId,
  });
  if (error) throw error;
  if (!isReviewState(data)) {
    throw new Error('The database returned an invalid vocabulary review state.');
  }
  return data;
}
