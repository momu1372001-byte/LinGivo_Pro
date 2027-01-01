import { getSupabaseClient } from './client';

export interface V51CustomVocabularyWord {
  id: string;
  word: string;
  translation: string;
}
export interface V51CustomVocabularyResult {
  word: V51CustomVocabularyWord;
  created: boolean;
  word_count: number;
  achievement_unlocked: boolean;
  already_applied: boolean;
}

export async function loadV51CustomVocabulary(): Promise<V51CustomVocabularyWord[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  const { data, error } = await client
    .from('user_custom_vocabulary')
    .select('word_key, english, translation')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.word_key,
    word: row.english,
    translation: row.translation,
  }));
}

export async function addV51CustomVocabularyWord(
  word: string,
  translation: string,
  operationId: string,
): Promise<V51CustomVocabularyResult> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured for custom vocabulary.');
  const { data, error } = await client.functions.invoke<{ result: V51CustomVocabularyResult }>(
    'lingivo-custom-vocabulary',
    { body: { word, translation, operation_id: operationId } },
  );
  if (error) throw error;
  if (!data?.result?.word || typeof data.result.word.id !== 'string') {
    throw new Error('The server returned an invalid custom vocabulary response.');
  }
  return data.result;
}
