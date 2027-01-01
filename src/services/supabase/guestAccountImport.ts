import { getLearnerStorageKeys } from '@/services/storage/learnerStorage';
import { getSupabaseClient } from './client';

type ImportDomain = 'profile' | 'preferences' | 'lesson_progress' | 'favorite';
interface ImportItem { domain: ImportDomain; source_key: string; payload: Record<string, unknown>; }
interface ImportResult { batchId: string; importedItems: number; replayedItems: number; }

function readObject(key: string): Record<string, unknown> {
  if (typeof window === 'undefined') return {};
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? 'null');
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  } catch { return {}; }
}
function readArrayOfStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0 && item.length <= 200))];
}
function safePreferenceValues(value: Record<string, unknown>): Record<string, unknown> {
  const blocked = /(xp|coin|streak|inventory|reward|premium|entitle|srs|ledger|claim|shield)/i;
  return Object.fromEntries(Object.entries(value).filter(([key, item]) =>
    !blocked.test(key)
    && (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean')
    && (typeof item !== 'string' || item.length <= 500)
    && (typeof item !== 'number' || Number.isFinite(item))
  ));
}
function buildGuestItems(): ImportItem[] {
  if (typeof window === 'undefined') return [];
  const keys = getLearnerStorageKeys(null);
  const state = readObject(keys.state);
  const legacyState = readObject('he1');
  const plus = readObject('he_plus');
  const profile = readObject(keys.profile);
  const preferences = readObject(keys.preferences);
  const progress = readObject('lingivo.lesson-progress.v1');
  const items: ImportItem[] = [];

  const displayName = [profile.name, state.name, legacyState.name]
    .find((value): value is string => typeof value === 'string' && value.trim().length > 0);
  if (displayName) items.push({ domain: 'profile', source_key: 'profile', payload: { display_name: displayName.trim().slice(0, 80) } });

  const safePreferences = {
    ...safePreferenceValues(preferences),
    ...safePreferenceValues({
      theme: state.th ?? plus.th, goal: state.goal, avatar: state.av,
      fontScale: plus.fs, speechRate: plus.rate, speechVoice: plus.voice, readingWidth: plus.wg,
    }),
  };
  const storedLocale = window.localStorage.getItem('hx_lang');
  const locale = typeof preferences.uiLocale === 'string' ? preferences.uiLocale : storedLocale || 'ar';
  let timeZone = 'UTC';
  try { timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { /* UTC fallback */ }
  if (Object.keys(safePreferences).length || ['ar', 'en', 'fr', 'es', 'tr'].includes(locale)) {
    items.push({
      domain: 'preferences', source_key: 'preferences',
      payload: { preferences: safePreferences, ui_locale: ['ar', 'en', 'fr', 'es', 'tr'].includes(locale) ? locale : 'ar', time_zone: timeZone },
    });
  }

  for (const [lessonId, value] of Object.entries(progress).sort(([a], [b]) => a.localeCompare(b))) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const record = value as Record<string, unknown>;
    if (typeof record.percentage !== 'number' || !Number.isFinite(record.percentage)
      || record.percentage < 0 || record.percentage > 100
      || typeof record.completedAt !== 'string' || Number.isNaN(Date.parse(record.completedAt))) continue;
    items.push({
      domain: 'lesson_progress', source_key: lessonId,
      payload: { percentage: Math.round(record.percentage), completed_at: new Date(record.completedAt).toISOString() },
    });
  }

  // Current namespaced favorites are safe to import; legacy fav identifiers are not assumed to be word IDs.
  let rawFavorites: unknown = null;
  try { rawFavorites = JSON.parse(window.localStorage.getItem(keys.favorites) ?? 'null'); } catch { /* ignore malformed local cache */ }
  const favoriteIds = Array.isArray(rawFavorites) ? readArrayOfStrings(rawFavorites)
    : rawFavorites && typeof rawFavorites === 'object' && !Array.isArray(rawFavorites)
      ? readArrayOfStrings((rawFavorites as Record<string, unknown>).wordIds) : [];
  for (const wordId of favoriteIds.sort()) items.push({ domain: 'favorite', source_key: wordId, payload: {} });
  return items;
}
async function fingerprint(items: ImportItem[]): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Secure browser hashing is unavailable; guest data was left untouched.');
  const bytes = new TextEncoder().encode(JSON.stringify(items));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('');
}

/** Retryable guest import. Local guest keys are intentionally never deleted. */
export async function importGuestSnapshot(userId: string): Promise<ImportResult | null> {
  if (!userId) throw new Error('Authenticated user id is required for guest import.');
  const client = getSupabaseClient();
  if (!client) return null;
  const items = buildGuestItems();
  if (!items.length) return null;
  const sourceFingerprint = await fingerprint(items);
  const ownerMarkerKey = 'lingivo.guest-import-owner.v1';
  let ownerMarker: { userId: string; fingerprint?: string } | null = null;
  try {
    const raw = window.localStorage.getItem(ownerMarkerKey);
    ownerMarker = raw ? JSON.parse(raw) as { userId: string; fingerprint?: string } : null;
  } catch {
    throw new Error('Guest import ownership marker is unreadable; local data was retained.');
  }
  if (ownerMarker?.userId && ownerMarker.userId !== userId) return null;
  // Bind this guest snapshot to the first account before sending any chunk. This
  // prevents the same shared browser guest data from silently copying to another account.
  try { window.localStorage.setItem(ownerMarkerKey, JSON.stringify({ userId, fingerprint: sourceFingerprint })); }
  catch { throw new Error('Could not safely lock guest import to this account; local data was retained.'); }
  const chunks: ImportItem[][] = [];
  for (let index = 0; index < items.length; index += 100) chunks.push(items.slice(index, index + 100));

  let batchId = '';
  let importedItems = 0;
  let replayedItems = 0;
  for (let index = 0; index < chunks.length; index += 1) {
    const { data, error } = await client.rpc('import_guest_snapshot', {
      p_source_fingerprint: sourceFingerprint, p_schema_version: 1,
      p_items: chunks[index], p_finalize: index === chunks.length - 1,
    });
    if (error) throw error;
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid guest import response.');
    const result = data as Record<string, unknown>;
    if (typeof result.batch_id !== 'string' || typeof result.status !== 'string') throw new Error('Incomplete guest import response.');
    batchId = result.batch_id;
    importedItems += typeof result.items_applied === 'number' ? result.items_applied : 0;
    replayedItems += typeof result.items_replayed === 'number' ? result.items_replayed : 0;
    if (index === chunks.length - 1 && result.status !== 'applied') throw new Error('Guest import did not reach the applied state.');
  }

  const { data: batch, error: verifyError } = await client.from('account_import_batches')
    .select('id,status').eq('id', batchId).maybeSingle();
  if (verifyError) throw verifyError;
  if (!batch || batch.status !== 'applied') throw new Error('Guest import could not be verified; local data was retained.');

  const { count, error: countError } = await client.from('account_import_items')
    .select('id', { count: 'exact', head: true }).eq('batch_id', batchId);
  if (countError) throw countError;
  if (count !== items.length) throw new Error('Guest import count mismatch; local data was retained.');
  try { window.localStorage.setItem(ownerMarkerKey, JSON.stringify({ userId, fingerprint: sourceFingerprint, status: 'verified' })); }
  catch { throw new Error('Import succeeded, but its local ownership receipt could not be saved. Guest data was retained.'); }
  return { batchId, importedItems, replayedItems };
}
