import { getSupabaseClient } from './client';

export type ContentFavoriteKind = 'story' | 'dialogue';

export interface StoryProgressSnapshot {
  storyId: string;
  status: 'in_progress' | 'completed';
  lastPosition?: number;
}
export interface DialogueProgressSnapshot {
  dialogueId: string;
  status: 'in_progress' | 'completed';
  bestScore?: number | null;
  completionCount?: number;
}
export interface CustomVocabularyEntry {
  english: string;
  translation: string;
  emoji?: string | null;
  ipa?: string | null;
}

const FAVORITE_QUEUE_PREFIX = 'lingivo.content-favorite-queue.v1.user.';

interface FavoriteMutation {
  contentType: ContentFavoriteKind;
  contentId: string;
  isFavorite: boolean;
}

function queueKey(userId: string): string {
  return FAVORITE_QUEUE_PREFIX + encodeURIComponent(userId);
}
function readQueue(userId: string): FavoriteMutation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(queueKey(userId)) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((item): item is FavoriteMutation => !!item && typeof item === 'object'
      && ((item as FavoriteMutation).contentType === 'story' || (item as FavoriteMutation).contentType === 'dialogue')
      && typeof (item as FavoriteMutation).contentId === 'string'
      && typeof (item as FavoriteMutation).isFavorite === 'boolean');
  } catch { return []; }
}
function writeQueue(userId: string, value: FavoriteMutation[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(queueKey(userId), JSON.stringify(value));
}
function queueFavorite(userId: string, mutation: FavoriteMutation): void {
  const next = readQueue(userId).filter((item) =>
    item.contentType !== mutation.contentType || item.contentId !== mutation.contentId);
  writeQueue(userId, [...next, mutation]);
}

async function applyFavorite(userId: string, mutation: FavoriteMutation): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client.rpc('set_user_content_favorite', {
    p_content_type: mutation.contentType,
    p_content_id: mutation.contentId,
    p_content_revision: 'v51',
    p_is_favorite: mutation.isFavorite,
  });
  if (error) throw error;
}

/** Persists a favorite toggle immediately and retains a user-scoped retry if offline. */
export async function setLearnerContentFavorite(
  userId: string,
  contentType: ContentFavoriteKind,
  contentId: string,
  isFavorite: boolean,
): Promise<void> {
  if (!userId || !contentId.trim()) throw new Error('Learner and content identifiers are required.');
  const mutation = { contentType, contentId, isFavorite };
  queueFavorite(userId, mutation);
  await applyFavorite(userId, mutation);
  writeQueue(userId, readQueue(userId).filter((item) =>
    item.contentType !== contentType || item.contentId !== contentId || item.isFavorite !== isFavorite));
}

/** Replays pending favorite mutations in order; a failed item remains queued. */
export async function retryLearnerContentFavorites(userId: string): Promise<void> {
  if (!userId) return;
  const pending = readQueue(userId);
  for (const mutation of pending) {
    await applyFavorite(userId, mutation);
    writeQueue(userId, readQueue(userId).filter((item) =>
      item.contentType !== mutation.contentType || item.contentId !== mutation.contentId || item.isFavorite !== mutation.isFavorite));
  }
}

/**
 * Continuously upserts the local story/dialogue learning state. Completion is
 * monotonic, positions/scores never decrease, and all writes are RLS owner-scoped.
 */
export async function syncLearnerContentProgress(
  userId: string,
  stories: StoryProgressSnapshot[],
  dialogues: DialogueProgressSnapshot[],
): Promise<void> {
  if (!userId) throw new Error('Authenticated learner id is required.');
  const client = getSupabaseClient();
  if (!client) return;

  if (stories.length) {
    const rows = stories.map((item) => ({
      user_id: userId,
      story_id: item.storyId,
      content_revision: 'v51',
      status: item.status,
      last_position: Math.max(0, Math.floor(item.lastPosition ?? 0)),
      completed_at: item.status === 'completed' ? new Date().toISOString() : null,
    }));
    const { error } = await client.from('user_story_progress').upsert(rows, {
      onConflict: 'user_id,story_id,content_revision',
    });
    if (error) throw error;
  }

  if (dialogues.length) {
    const rows = dialogues.map((item) => ({
      user_id: userId,
      dialogue_id: item.dialogueId,
      content_revision: 'v51',
      status: item.status,
      best_score: item.bestScore ?? null,
      completion_count: Math.max(0, Math.floor(item.completionCount ?? (item.status === 'completed' ? 1 : 0))),
      completed_at: item.status === 'completed' ? new Date().toISOString() : null,
    }));
    const { error } = await client.from('user_dialogue_progress').upsert(rows, {
      onConflict: 'user_id,dialogue_id,content_revision',
    });
    if (error) throw error;
  }
}

/** Validates and upserts custom words through an auth.uid()-scoped RPC. */
export async function syncLearnerCustomVocabulary(
  userId: string,
  entries: CustomVocabularyEntry[],
): Promise<void> {
  if (!userId) throw new Error('Authenticated learner id is required.');
  const client = getSupabaseClient();
  if (!client) return;
  const unique = new Map<string, CustomVocabularyEntry>();
  for (const entry of entries) {
    const english = entry.english.trim();
    const translation = entry.translation.trim();
    if (!english || english.length > 100 || !translation || translation.length > 200) continue;
    unique.set(english.toLowerCase(), { ...entry, english, translation });
  }
  for (const [key, entry] of unique) {
    const { error } = await client.rpc('upsert_user_custom_vocabulary', {
      p_word_key: 'custom:' + key,
      p_english: entry.english,
      p_translation: entry.translation,
      p_emoji: entry.emoji ?? null,
      p_ipa: entry.ipa ?? null,
    });
    if (error) throw error;
  }
}


/** Uploads the existing v51 PLUS custom-word snapshot without deleting local data. */
export async function syncLegacyCustomVocabulary(userId: string): Promise<void> {
  if (!userId || typeof window === 'undefined') return;
  let legacy: Record<string, unknown> = {};
  try {
    const ownerRaw = window.localStorage.getItem('lingivo.guest-import-owner.v1');
    const owner = ownerRaw ? JSON.parse(ownerRaw) as { userId?: unknown } : null;
    if (!owner || owner.userId !== userId) return;
    const raw: unknown = JSON.parse(window.localStorage.getItem('he_plus') ?? 'null');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) legacy = raw as Record<string, unknown>;
  } catch { return; }
  const rows = Array.isArray(legacy.cw) ? legacy.cw : [];
  const entries: CustomVocabularyEntry[] = rows.flatMap((row) => {
    if (!Array.isArray(row) || typeof row[0] !== 'string' || typeof row[1] !== 'string') return [];
    return [{
      english: row[0],
      translation: row[1],
      emoji: typeof row[2] === 'string' ? row[2] : null,
      ipa: typeof row[3] === 'string' ? row[3] : null,
    }];
  });
  await syncLearnerCustomVocabulary(userId, entries);
}


/** Reads only the authenticated owner's custom vocabulary under table RLS. */
export async function loadLearnerCustomVocabulary(userId: string): Promise<CustomVocabularyEntry[]> {
  if (!userId) throw new Error('Authenticated learner id is required.');
  const client = getSupabaseClient();
  if (!client) return [];
  const { data, error } = await client
    .from('user_custom_vocabulary')
    .select('english,translation,emoji,ipa')
    .eq('user_id', userId)
    .order('english', { ascending: true });
  if (error) throw error;
  return (data ?? []).flatMap((row) =>
    typeof row.english === 'string' && typeof row.translation === 'string'
      ? [{ english: row.english, translation: row.translation, emoji: row.emoji, ipa: row.ipa }]
      : []);
}

/** Removes one custom word using the auth.uid()-scoped delete RPC. */
export async function deleteLearnerCustomVocabulary(userId: string, english: string): Promise<void> {
  if (!userId || !english.trim()) throw new Error('Learner and word identifiers are required.');
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client.rpc('delete_user_custom_vocabulary', {
    p_word_key: 'custom:' + english.trim().toLowerCase(),
  });
  if (error) throw error;
}
