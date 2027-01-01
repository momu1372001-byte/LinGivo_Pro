import { getSupabaseClient } from './client';
import { getLearnerStorageKeys } from '@/services/storage/learnerStorage';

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
const PROGRESS_QUEUE_PREFIX = 'lingivo.content-progress-queue.v1.user.';

interface FavoriteMutation {
  contentType: ContentFavoriteKind;
  contentId: string;
  isFavorite: boolean;
}

interface ProgressMutation {
  stories: StoryProgressSnapshot[];
  dialogues: DialogueProgressSnapshot[];
}
function progressQueueKey(userId: string): string {
  return PROGRESS_QUEUE_PREFIX + encodeURIComponent(userId);
}
function readProgressQueue(userId: string): ProgressMutation {
  if (typeof window === 'undefined') return { stories: [], dialogues: [] };
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(progressQueueKey(userId)) ?? 'null');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { stories: [], dialogues: [] };
    const value = raw as Record<string, unknown>;
    return {
      stories: Array.isArray(value.stories) ? value.stories.filter((item): item is StoryProgressSnapshot =>
        !!item && typeof item === 'object' && typeof (item as StoryProgressSnapshot).storyId === 'string'
        && ((item as StoryProgressSnapshot).status === 'in_progress' || (item as StoryProgressSnapshot).status === 'completed')) : [],
      dialogues: Array.isArray(value.dialogues) ? value.dialogues.filter((item): item is DialogueProgressSnapshot =>
        !!item && typeof item === 'object' && typeof (item as DialogueProgressSnapshot).dialogueId === 'string'
        && ((item as DialogueProgressSnapshot).status === 'in_progress' || (item as DialogueProgressSnapshot).status === 'completed')) : [],
    };
  } catch { return { stories: [], dialogues: [] }; }
}
function mergeProgressQueue(left: ProgressMutation, right: ProgressMutation): ProgressMutation {
  const stories = new Map<string, StoryProgressSnapshot>();
  for (const item of [...left.stories, ...right.stories]) {
    const previous = stories.get(item.storyId);
    stories.set(item.storyId, {
      storyId: item.storyId,
      status: previous?.status === 'completed' || item.status === 'completed' ? 'completed' : 'in_progress',
      lastPosition: Math.max(previous?.lastPosition ?? 0, item.lastPosition ?? 0),
    });
  }
  const dialogues = new Map<string, DialogueProgressSnapshot>();
  for (const item of [...left.dialogues, ...right.dialogues]) {
    const previous = dialogues.get(item.dialogueId);
    dialogues.set(item.dialogueId, {
      dialogueId: item.dialogueId,
      status: previous?.status === 'completed' || item.status === 'completed' ? 'completed' : 'in_progress',
      bestScore: Math.max(previous?.bestScore ?? 0, item.bestScore ?? 0),
      completionCount: Math.max(previous?.completionCount ?? 0, item.completionCount ?? 0),
    });
  }
  return { stories: [...stories.values()], dialogues: [...dialogues.values()] };
}
function writeProgressQueue(userId: string, value: ProgressMutation): void {
  if (typeof window === 'undefined') return;
  const key = progressQueueKey(userId);
  try {
    if (!value.stories.length && !value.dialogues.length) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch { /* Cloud writes must still proceed when browser storage is unavailable. */ }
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
  try { window.localStorage.setItem(queueKey(userId), JSON.stringify(value)); }
  catch { /* The online RPC remains authoritative when retry storage is unavailable. */ }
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
async function writeLearnerContentProgress(
  userId: string,
  stories: StoryProgressSnapshot[],
  dialogues: DialogueProgressSnapshot[],
): Promise<void> {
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

/** Queues local progress before sending, so offline and failed writes are retried safely. */
export async function syncLearnerContentProgress(
  userId: string,
  stories: StoryProgressSnapshot[],
  dialogues: DialogueProgressSnapshot[],
): Promise<void> {
  if (!userId) throw new Error('Authenticated learner id is required.');
  const pending = mergeProgressQueue(readProgressQueue(userId), { stories, dialogues });
  writeProgressQueue(userId, pending);
  const snapshot = JSON.stringify(pending);
  await writeLearnerContentProgress(userId, pending.stories, pending.dialogues);
  if (typeof window !== 'undefined') {
    try {
      if (window.localStorage.getItem(progressQueueKey(userId)) === snapshot) {
        writeProgressQueue(userId, { stories: [], dialogues: [] });
      }
    } catch { /* The cloud write already succeeded; retain best-effort local state. */ }
  }
}

/** Retries durable story/dialogue progress queued for this account. */
export async function retryLearnerContentProgress(userId: string): Promise<void> {
  if (!userId) return;
  const pending = readProgressQueue(userId);
  if (!pending.stories.length && !pending.dialogues.length) return;
  await writeLearnerContentProgress(userId, pending.stories, pending.dialogues);
  if (typeof window !== 'undefined') {
    try {
      if (window.localStorage.getItem(progressQueueKey(userId)) === JSON.stringify(pending)) {
        writeProgressQueue(userId, { stories: [], dialogues: [] });
      }
    } catch { /* Leave the queue for a later retry if storage is temporarily blocked. */ }
  }
}

/** Loads the authenticated learner's cloud story/dialogue progress and favorites. */
export async function loadLearnerContentSnapshot(userId: string): Promise<ProgressMutation & {
  storyFavorites: string[];
  dialogueFavorites: string[];
}> {
  if (!userId) throw new Error('Authenticated learner id is required.');
  const client = getSupabaseClient();
  if (!client) return { stories: [], dialogues: [], storyFavorites: [], dialogueFavorites: [] };
  const [storiesResult, dialoguesResult, favoritesResult] = await Promise.all([
    client.from('user_story_progress')
      .select('story_id,status,last_position')
      .eq('user_id', userId)
      .eq('content_revision', 'v51'),
    client.from('user_dialogue_progress')
      .select('dialogue_id,status,best_score,completion_count')
      .eq('user_id', userId)
      .eq('content_revision', 'v51'),
    client.from('user_content_favorites')
      .select('content_type,content_id')
      .eq('user_id', userId)
      .eq('content_revision', 'v51'),
  ]);
  if (storiesResult.error) throw storiesResult.error;
  if (dialoguesResult.error) throw dialoguesResult.error;
  if (favoritesResult.error) throw favoritesResult.error;
  const stories: StoryProgressSnapshot[] = (storiesResult.data ?? []).flatMap((row) =>
    typeof row.story_id === 'string' && (row.status === 'completed' || row.status === 'in_progress')
      ? [{ storyId: row.story_id, status: row.status, lastPosition: row.last_position ?? 0 }]
      : []);
  const dialogues: DialogueProgressSnapshot[] = (dialoguesResult.data ?? []).flatMap((row) =>
    typeof row.dialogue_id === 'string' && (row.status === 'completed' || row.status === 'in_progress')
      ? [{ dialogueId: row.dialogue_id, status: row.status, bestScore: row.best_score, completionCount: row.completion_count }]
      : []);
  const storyFavorites = (favoritesResult.data ?? [])
    .filter((row) => row.content_type === 'story' && typeof row.content_id === 'string')
    .map((row) => row.content_id);
  const dialogueFavorites = (favoritesResult.data ?? [])
    .filter((row) => row.content_type === 'dialogue' && typeof row.content_id === 'string')
    .map((row) => row.content_id);
  return { stories, dialogues, storyFavorites, dialogueFavorites };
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
      p_emoji: entry.emoji ?? undefined,
      p_ipa: entry.ipa ?? undefined,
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


/** Uploads eligible legacy guest words, then refreshes the authenticated owner's local copy. */
export async function refreshLearnerCustomVocabulary(userId: string): Promise<CustomVocabularyEntry[]> {
  if (!userId) throw new Error('Authenticated learner id is required.');
  await syncLegacyCustomVocabulary(userId);
  const entries = await loadLearnerCustomVocabulary(userId);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getLearnerStorageKeys(userId).customVocabulary, JSON.stringify(entries));
    } catch { /* The cloud remains the durable source if local caching is unavailable. */ }
  }
  return entries;
}
