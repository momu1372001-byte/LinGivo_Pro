import { getSupabaseClient } from './client';

export type LessonProgressRecord = Record<string, { percentage: number; completedAt: string }>;

const pendingKey = (userId: string) =>
  `lingivo.lesson-progress.pending.v1.user.${encodeURIComponent(userId)}`;

function validRecord(value: unknown): value is { percentage: number; completedAt: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return typeof row.percentage === 'number' && Number.isFinite(row.percentage)
    && row.percentage >= 0 && row.percentage <= 100
    && typeof row.completedAt === 'string' && Number.isFinite(Date.parse(row.completedAt));
}

function normalizeProgress(value: LessonProgressRecord): LessonProgressRecord {
  return Object.fromEntries(Object.entries(value).flatMap(([lessonId, record]) =>
    lessonId.trim() && lessonId.length <= 200 && validRecord(record)
      ? [[lessonId, {
        percentage: Math.max(0, Math.min(100, Math.round(record.percentage))),
        completedAt: new Date(record.completedAt).toISOString(),
      }]]
      : []));
}

function readPending(userId: string): LessonProgressRecord {
  if (typeof window === 'undefined') return {};
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(pendingKey(userId)) ?? '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw)
      ? normalizeProgress(raw as LessonProgressRecord) : {};
  } catch { return {}; }
}

function writePending(userId: string, progress: LessonProgressRecord): void {
  if (typeof window === 'undefined') return;
  const key = pendingKey(userId);
  try {
    if (Object.keys(progress).length) window.localStorage.setItem(key, JSON.stringify(progress));
    else window.localStorage.removeItem(key);
  } catch { /* Keep the online write available even when local retry storage is blocked. */ }
}

function mergeProgress(...snapshots: LessonProgressRecord[]): LessonProgressRecord {
  const merged: LessonProgressRecord = {};
  for (const snapshot of snapshots) {
    for (const [lessonId, record] of Object.entries(normalizeProgress(snapshot))) {
      const previous = merged[lessonId];
      merged[lessonId] = {
        percentage: Math.max(previous?.percentage ?? 0, record.percentage),
        completedAt: new Date(Math.max(
          previous ? Date.parse(previous.completedAt) : 0,
          Date.parse(record.completedAt),
        )).toISOString(),
      };
    }
  }
  return merged;
}

async function writeProgress(userId: string, progress: LessonProgressRecord): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const rows = Object.entries(normalizeProgress(progress)).map(([lessonId, record]) => ({
    user_id: userId,
    lesson_id: lessonId,
    percentage: record.percentage,
    completed_at: record.completedAt,
  }));
  if (!rows.length) return;
  const { error } = await client.from('lesson_progress').upsert(rows, { onConflict: 'user_id,lesson_id' });
  if (error) throw error;
}

function clearIfUnchanged(userId: string, snapshot: LessonProgressRecord): void {
  if (typeof window === 'undefined') return;
  const key = pendingKey(userId);
  try {
    if (window.localStorage.getItem(key) === JSON.stringify(snapshot)) writePending(userId, {});
  } catch { /* A later online/foreground retry will safely replay the same upsert. */ }
}

/**
 * Merges local and remote lesson progress monotonically. A pending snapshot is
 * persisted before the network write and is removed only if it has not changed
 * while the request was in flight.
 */
export async function syncLessonProgress(userId: string, local: LessonProgressRecord): Promise<LessonProgressRecord> {
  if (!userId) throw new Error('A learner user id is required.');
  const client = getSupabaseClient();
  if (!client) return normalizeProgress(local);

  const { data, error } = await client
    .from('lesson_progress')
    .select('lesson_id, percentage, completed_at')
    .eq('user_id', userId);
  if (error) throw error;

  const remote: LessonProgressRecord = Object.fromEntries((data ?? []).flatMap((row) =>
    typeof row.lesson_id === 'string' && typeof row.percentage === 'number'
      && typeof row.completed_at === 'string'
      ? [[row.lesson_id, { percentage: row.percentage, completedAt: row.completed_at }]]
      : []));
  const merged = mergeProgress(remote, local, readPending(userId));
  writePending(userId, mergeProgress(readPending(userId), merged));
  const pending = readPending(userId);
  await writeProgress(userId, pending);
  clearIfUnchanged(userId, pending);
  return mergeProgress(merged, pending);
}

/** Queues a local change before attempting its cloud upsert. */
export async function saveLessonProgress(userId: string, progress: LessonProgressRecord): Promise<void> {
  if (!userId) throw new Error('A learner user id is required.');
  const client = getSupabaseClient();
  if (!client) return;
  const pending = mergeProgress(readPending(userId), progress);
  writePending(userId, pending);
  await writeProgress(userId, pending);
  clearIfUnchanged(userId, pending);
}

/** Replays this account's durable lesson-progress queue after reconnect or sign-in. */
export async function retryLessonProgress(userId: string): Promise<void> {
  if (!userId) return;
  const pending = readPending(userId);
  if (!Object.keys(pending).length) return;
  await writeProgress(userId, pending);
  clearIfUnchanged(userId, pending);
}

/** Permanently clears remote progress and its queued retry snapshot. */
export async function clearLessonProgress(userId: string): Promise<void> {
  if (!userId) throw new Error('A learner user id is required.');
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client.from('lesson_progress').delete().eq('user_id', userId);
  if (error) throw error;
  writePending(userId, {});
}
