import { getSupabaseClient } from './client';

export interface V51SpeedChallengeQuestion {
  id: string;
  prompt: string;
  options: string[];
}
export interface V51SpeedChallenge {
  id: string;
  status: 'active' | 'completed' | 'expired';
  expires_at: string;
  duration_seconds?: number;
  questions: V51SpeedChallengeQuestion[];
}
export interface V51SpeedChallengeResult {
  challenge_id: string;
  score: number;
  xp: number;
  coins: number;
  previous_best: number;
  best_score: number;
  new_record: boolean;
  achievement_unlocked: boolean;
  already_completed: boolean;
  correct_count: number;
  question_count: number;
}

function client() {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured for speed challenges.');
  return supabase;
}

export async function startV51SpeedChallenge(operationId: string): Promise<V51SpeedChallenge> {
  const { data, error } = await client().functions.invoke<{ challenge: V51SpeedChallenge }>(
    'lingivo-speed-challenge',
    { body: { action: 'start', operation_id: operationId } },
  );
  if (error) throw error;
  if (!data?.challenge || typeof data.challenge.id !== 'string' || !Array.isArray(data.challenge.questions)
    || data.challenge.questions.length !== 10) {
    throw new Error('The server returned an invalid speed challenge.');
  }
  return data.challenge;
}

export async function completeV51SpeedChallenge(
  challengeId: string,
  answers: Array<{ question_id: string; answer: string }>,
): Promise<V51SpeedChallengeResult> {
  const { data, error } = await client().functions.invoke<{ result: V51SpeedChallengeResult }>(
    'lingivo-speed-challenge',
    { body: { action: 'complete', challenge_id: challengeId, answers } },
  );
  if (error) throw error;
  if (!data?.result || data.result.challenge_id !== challengeId
    || typeof data.result.score !== 'number' || typeof data.result.xp !== 'number') {
    throw new Error('The server returned an invalid speed challenge result.');
  }
  return data.result;
}
