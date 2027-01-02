import { getSupabaseClient } from './client';

async function invokeLearningSession(body: Record<string, unknown>): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured for trusted roleplay evidence.');
  const { data, error } = await client.functions.invoke('lingivo-learning-session', { body });
  if (error) throw error;
  if (!data?.ok) throw new Error('The server did not confirm roleplay evidence.');
}

export async function recordRoleplayHint(
  sessionId: string,
  dialogueId: string,
  turnIndex: number,
): Promise<void> {
  await invokeLearningSession({
    action: 'roleplay_hint',
    session_id: sessionId,
    dialogue_id: dialogueId,
    turn_index: turnIndex,
  });
}

export async function recordRoleplayTurnEvidence(
  sessionId: string,
  dialogueId: string,
  turnIndex: number,
  responseText: string,
): Promise<void> {
  await invokeLearningSession({
    action: 'roleplay_turn',
    session_id: sessionId,
    dialogue_id: dialogueId,
    turn_index: turnIndex,
    response_text: responseText,
  });
}
