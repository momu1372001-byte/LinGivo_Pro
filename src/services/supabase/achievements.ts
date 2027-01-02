import { getSupabaseClient } from './client';

export interface TrustedAchievement {
  achievement_id: string;
  unlocked_at: string;
}

export async function loadTrustedAchievements(userId: string): Promise<TrustedAchievement[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  const { data, error } = await client
    .from('user_achievements')
    .select('achievement_id, unlocked_at')
    .eq('user_id', userId)
    .eq('achievement_revision', 'v51')
    .order('unlocked_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).filter((row) => typeof row.achievement_id === 'string');
}
