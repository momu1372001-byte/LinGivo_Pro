import { getSupabaseClient } from './client';

interface PendingFavoriteMutation {
  wordId: string;
  isFavorite: boolean;
}

function pendingKey(userId: string): string {
  return `lingivo.vocabulary-favorites.pending.v1.user.${encodeURIComponent(userId)}`;
}

function readPending(userId: string): PendingFavoriteMutation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(pendingKey(userId)) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((item) => item && typeof item === 'object'
      && typeof (item as PendingFavoriteMutation).wordId === 'string'
      && typeof (item as PendingFavoriteMutation).isFavorite === 'boolean'
      ? [{ wordId: (item as PendingFavoriteMutation).wordId, isFavorite: (item as PendingFavoriteMutation).isFavorite }]
      : []);
  } catch {
    return [];
  }
}

function writePending(userId: string, mutations: PendingFavoriteMutation[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(pendingKey(userId), JSON.stringify(mutations));
}

function queueMutation(userId: string, mutation: PendingFavoriteMutation): void {
  const pending = readPending(userId).filter((item) => item.wordId !== mutation.wordId);
  writePending(userId, [...pending, mutation]);
}

/** Loads remote favorites, applies queued offline changes, and safely reconciles the local set. */
export async function syncVocabularyFavorites(userId: string, localWordIds: string[]): Promise<string[]> {
  if (!userId) throw new Error('A learner user id is required.');
  const client = getSupabaseClient();
  if (!client) return [...new Set(localWordIds)];

  const { data, error } = await client
    .from('vocabulary_favorites')
    .select('word_id')
    .eq('user_id', userId);
  if (error) throw error;

  const remoteIds = new Set((data ?? []).map((row) => row.word_id));
  const desiredIds = new Set([...remoteIds, ...localWordIds]);
  const pending = readPending(userId);
  for (const mutation of pending) {
    if (mutation.isFavorite) desiredIds.add(mutation.wordId);
    else desiredIds.delete(mutation.wordId);
  }

  const toAdd = [...desiredIds].filter((wordId) => !remoteIds.has(wordId));
  const toRemove = [...remoteIds].filter((wordId) => !desiredIds.has(wordId));

  if (toAdd.length) {
    const { error: insertError } = await client.from('vocabulary_favorites').upsert(
      toAdd.map((wordId) => ({ user_id: userId, word_id: wordId })),
      { onConflict: 'user_id,word_id', ignoreDuplicates: true },
    );
    if (insertError) throw insertError;
  }
  if (toRemove.length) {
    const { error: deleteError } = await client
      .from('vocabulary_favorites')
      .delete()
      .eq('user_id', userId)
      .in('word_id', toRemove);
    if (deleteError) throw deleteError;
  }

  writePending(userId, []);
  return [...desiredIds];
}

/** Applies a favorite toggle immediately; failed network writes remain queued for retry. */
export async function setVocabularyFavorite(userId: string, wordId: string, isFavorite: boolean): Promise<void> {
  if (!userId || !wordId.trim()) throw new Error('A learner id and word id are required.');
  const client = getSupabaseClient();
  if (!client) return;

  queueMutation(userId, { wordId, isFavorite });
  const result = isFavorite
    ? await client.from('vocabulary_favorites').upsert(
        { user_id: userId, word_id: wordId },
        { onConflict: 'user_id,word_id', ignoreDuplicates: true },
      )
    : await client.from('vocabulary_favorites').delete().eq('user_id', userId).eq('word_id', wordId);

  if (result.error) throw result.error;
  writePending(userId, readPending(userId).filter((item) => item.wordId !== wordId));
}
