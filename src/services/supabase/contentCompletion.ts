import { getSupabaseClient } from './client';

export async function completeV51Content(
  contextType: 'story' | 'dialogue',
  contentId: string,
  sessionId: string,
  operationId: string = crypto.randomUUID(),
): Promise<{ reward: { xp: number; coins: number; already_claimed: boolean; stars?: number; trust?: number; turn_xp?: number; progress_bonus?: number; daily_bonus?: number } }> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured for verified content completion.');
  const { data, error } = await client.functions.invoke<{
    reward: { xp: number; coins: number; already_claimed: boolean; stars?: number; trust?: number; turn_xp?: number; progress_bonus?: number; daily_bonus?: number };
  }>('lingivo-content-completion', {
    body: { context_type: contextType, content_id: contentId, session_id: sessionId, operation_id: operationId },
  });
  if (error) throw error;
  if (!data?.reward) throw new Error('The server returned an invalid content reward response.');
  return data;
}

export async function hasV51DialogueRewardClaim(userId: string, dialogueId: string): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  const { data, error } = await client
    .from('reward_claims')
    .select('id')
    .eq('user_id', userId)
    .eq('reward_type', 'dialogue_completion')
    .eq('reward_id', dialogueId)
    .is('claim_period', null)
    .limit(1);
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}
