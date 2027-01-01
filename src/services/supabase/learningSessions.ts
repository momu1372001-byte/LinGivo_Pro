import { getSupabaseClient } from './client';

export async function startMeasuredLearningSession(
  contextType: 'lesson' | 'story' | 'dialogue' | 'review',
  contextId: string,
): Promise<string> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const { data, error } = await client.functions.invoke<{ session: { session_id: string } }>(
    'lingivo-learning-session',
    { body: { action: 'start', context_type: contextType, context_id: contextId } },
  );
  if (error) throw error;
  const sessionId = data?.session?.session_id;
  if (typeof sessionId !== 'string') throw new Error('The server returned an invalid learning session.');
  return sessionId;
}

export async function heartbeatMeasuredLearningSession(sessionId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client.functions.invoke('lingivo-learning-session', {
    body: { action: 'heartbeat', session_id: sessionId },
  });
  if (error) throw error;
}

export async function endMeasuredLearningSession(sessionId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client.functions.invoke('lingivo-learning-session', {
    body: { action: 'end', session_id: sessionId },
  });
  if (error) throw error;
}
