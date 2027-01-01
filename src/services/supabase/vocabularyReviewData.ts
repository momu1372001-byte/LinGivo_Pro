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

/**
 * Records activity only after the review RPC has committed its event.
 * The review operation ID is reused so a retry cannot advance the streak twice.
 */
export async function recordVocabularyReviewActivity(
  wordId: string,
  operationId: string,
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const { error } = await client.functions.invoke('lingivo-learning-activity', {
    body: {
      word_id: wordId,
      content_revision: 'v51',
      review_operation_id: operationId,
    },
  });
  if (error) throw error;
}

/** Loads only the authenticated learner's v51 review state (RLS enforces ownership). */
export async function loadVocabularyReviewStates(
  wordIds: string[],
  contentRevision = 'v51',
): Promise<VocabularyReviewState[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  const uniqueIds = [...new Set(wordIds.filter((id) => typeof id === 'string' && id.trim().length > 0))];
  if (!uniqueIds.length) return [];
  const { data, error } = await client
    .from('vocabulary_review_state')
    .select('user_id,word_id,content_revision,algorithm_version,repetitions,interval_days,ease_factor,next_review_at,last_reviewed_at,learning_step,learning_step_minutes,previous_interval_days,lapse_count,learning_active,updated_at')
    .eq('content_revision', contentRevision)
    .in('word_id', uniqueIds);
  if (error) throw error;
  if (!Array.isArray(data) || !data.every((row) => {
    if (!row || typeof row !== 'object') return false;
    const value = row as Record<string, unknown>;
    return typeof value.user_id === 'string'
      && typeof value.word_id === 'string'
      && typeof value.content_revision === 'string'
      && typeof value.algorithm_version === 'string'
      && typeof value.repetitions === 'number'
      && typeof value.interval_days === 'number'
      && (value.ease_factor === null || typeof value.ease_factor === 'number')
      && typeof value.next_review_at === 'string'
      && (value.last_reviewed_at === null || typeof value.last_reviewed_at === 'string')
      && (value.learning_step === 0 || value.learning_step === 1)
      && (value.learning_step_minutes === 1 || value.learning_step_minutes === 10)
      && typeof value.previous_interval_days === 'number'
      && typeof value.lapse_count === 'number'
      && typeof value.learning_active === 'boolean'
      && typeof value.updated_at === 'string';
  })) {
    throw new Error('The database returned invalid vocabulary review records.');
  }
  return data as VocabularyReviewState[];
}
