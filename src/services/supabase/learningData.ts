import { getSupabaseClient } from './client';

export type LessonProgressRecord = Record<string, { percentage: number; completedAt: string }>;

export async function syncLessonProgress(userId: string, local: LessonProgressRecord): Promise<LessonProgressRecord> {
  const client = getSupabaseClient();
  if (!client) return local;

  const { data, error } = await client
    .from('lesson_progress')
    .select('lesson_id, percentage, completed_at')
    .eq('user_id', userId);
  if (error) throw error;

  const merged: LessonProgressRecord = { ...local };
  for (const row of data ?? []) {
    const localRecord = merged[row.lesson_id];
    const remoteRecord = { percentage: row.percentage, completedAt: row.completed_at };
    if (!localRecord || Date.parse(remoteRecord.completedAt) > Date.parse(localRecord.completedAt)) {
      merged[row.lesson_id] = remoteRecord;
    }
  }

  const rows = Object.entries(merged).map(([lessonId, record]) => ({
    user_id: userId,
    lesson_id: lessonId,
    percentage: Math.max(0, Math.min(100, Math.round(record.percentage))),
    completed_at: record.completedAt,
  }));
  if (rows.length) {
    const { error: saveError } = await client
      .from('lesson_progress')
      .upsert(rows, { onConflict: 'user_id,lesson_id' });
    if (saveError) throw saveError;
  }
  return merged;
}

export async function saveLessonProgress(userId: string, progress: LessonProgressRecord): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const rows = Object.entries(progress).map(([lessonId, record]) => ({
    user_id: userId,
    lesson_id: lessonId,
    percentage: Math.max(0, Math.min(100, Math.round(record.percentage))),
    completed_at: record.completedAt,
  }));
  if (!rows.length) return;
  const { error } = await client.from('lesson_progress').upsert(rows, { onConflict: 'user_id,lesson_id' });
  if (error) throw error;
}

/** Permanently clears the authenticated learner's synced lesson progress. */
export async function clearLessonProgress(userId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client.from('lesson_progress').delete().eq('user_id', userId);
  if (error) throw error;
}
