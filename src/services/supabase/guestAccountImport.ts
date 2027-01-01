import { getLearnerStorageKeys } from '@/services/storage/learnerStorage';
import { getSupabaseClient } from './client';
import type { Json } from './database.types';

type ImportDomain = 'profile' | 'preferences' | 'lesson_progress' | 'lesson_node_progress' | 'favorite' | 'story_progress' | 'dialogue_progress' | 'content_favorite' | 'vocabulary_learning' | 'legacy_srs_snapshot' | 'custom_vocabulary';
interface ImportItem { domain: ImportDomain; source_key: string; payload: Record<string, unknown>; }
interface ImportResult { batchId: string; importedItems: number; replayedItems: number; }

function readObject(key: string): Record<string, unknown> {
  if (typeof window === 'undefined') return {};
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? 'null');
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  } catch { return {}; }
}
const V51_STORY_IDS = new Set(["s1","s2","s3","s4","s5","s6","s7","s8","s9","s10","s11","s12","s13","s14","s15","s16","s17","s18","s19","s20","s21","s22","s23","s24","s25","s26","s27","s28","s29","s30"]);
const V51_DIALOGUE_IDS = new Set(["d1","d2","d3","d4","d5","d6","d7","d8","d9","d10","d11","d12","d13","d14","d15","d16","d17","d18","d19","d20","d21","d22","d23","d24","d25","d26","d27","d28","d29","d30","d31","d32","d33","d34","d35","d36","d37","d38","d39","d40","d41","d42","d43","d44","d45","d46","d47","d48","d49","d50","immersion-air","immersion-aitalk","immersion-art","immersion-bank","immersion-bday","immersion-brown","immersion-bus","immersion-c1_board","immersion-c1_critic","immersion-c1_debate","immersion-c1_heal","immersion-c1_idiom","immersion-c1_mediate","immersion-c1_startup","immersion-c1_summit","immersion-c1_time","immersion-c1_viva","immersion-camp","immersion-cook","immersion-court","immersion-crisis","immersion-doc","immersion-doctor2","immersion-eco","immersion-emma","immersion-event","immersion-farm","immersion-flat","immersion-gym","immersion-holmes","immersion-home","immersion-hotel","immersion-island","immersion-jack","immersion-lib","immersion-market","immersion-mars","immersion-news","immersion-nova","immersion-park","immersion-pet","immersion-phone","immersion-pitch","immersion-police","immersion-post","immersion-radio","immersion-red","immersion-salary","immersion-school","immersion-shop","immersion-taxi","immersion-team","immersion-toy","immersion-trip","immersion-vet","immersion-zoo","p01","p02","p03","p04","p05","p06","p07","p08","p09","p10","p11","p12","p13","p14","p15","p16","p17","p18","p19","p20","p21","p22","p23","p24","p25","p26","p27","p28","p29","p30","p31","p32","p33","p34","p35","p36","p37","p38","p39","p40","p41","p42","p43","p44","p45","p46","p47","p48","p49","p50"]);
const V51_WORD_IDS: Record<string, string> = {"hello":"v51-word-hello","i":"v51-word-i","name":"v51-word-name","teacher":"v51-word-teacher","egypt":"v51-word-egypt","you":"v51-word-you","from":"v51-word-from","where":"v51-word-where","student":"v51-word-student","friend":"v51-word-friend","water":"v51-word-water","coffee":"v51-word-coffee","apple":"v51-word-apple","bread":"v51-word-bread","want":"v51-word-want","like":"v51-word-like","mother":"v51-word-mother","father":"v51-word-father","brother":"v51-word-brother","sister":"v51-word-sister","family":"v51-word-family","red":"v51-word-red","blue":"v51-word-blue","green":"v51-word-green","yellow":"v51-word-yellow","one":"v51-word-one","two":"v51-word-two","three":"v51-word-three","four":"v51-word-four","five":"v51-word-five","home":"v51-word-home","school":"v51-word-school","market":"v51-word-market","city":"v51-word-city","go":"v51-word-go","eat":"v51-word-eat","read":"v51-word-read","sleep":"v51-word-sleep","work":"v51-word-work","play":"v51-word-play","sun":"v51-word-sun","rain":"v51-word-rain","hot":"v51-word-hot","cold":"v51-word-cold","today":"v51-word-today","head":"v51-word-head","hand":"v51-word-hand","eye":"v51-word-eye","doctor":"v51-word-doctor","help":"v51-word-help","buy":"v51-word-buy","price":"v51-word-price","shirt":"v51-word-shirt","shoes":"v51-word-shoes","money":"v51-word-money","train":"v51-word-train","ticket":"v51-word-ticket","airport":"v51-word-airport","hotel":"v51-word-hotel","trip":"v51-word-trip","happy":"v51-word-happy","sad":"v51-word-sad","tired":"v51-word-tired","music":"v51-word-music","movie":"v51-word-movie"};
const LEGACY_WORD_KEY_BY_ENGLISH: Record<string, string> = {"hello":"hello","i":"i","name":"name","teacher":"teacher","egypt":"egypt","you":"you","from":"from","where":"where","student":"student","friend":"friend","water":"water","coffee":"coffee","apple":"apple","bread":"bread","want":"want","like":"like","mother":"mother","father":"father","brother":"brother","sister":"sister","family":"family","red":"red","blue":"blue","green":"green","yellow":"yellow","one":"one","two":"two","three":"three","four":"four","five":"five","home":"home","school":"school","market":"market","city":"city","go":"go","eat":"eat","read":"read","sleep":"sleep","work":"work","play":"play","sun":"sun","rain":"rain","hot":"hot","cold":"cold","today":"today","head":"head","hand":"hand","eye":"eye","doctor":"doctor","help":"help","buy":"buy","price":"price","shirt":"shirt","shoes":"shoes","money":"money","train":"train","ticket":"ticket","airport":"airport","hotel":"hotel","trip":"trip","happy":"happy","sad":"sad","tired":"tired","music":"music","movie":"movie"};

function embeddedObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    } catch { return {}; }
  }
  return {};
}
function uniqueIds(value: unknown): string[] {
  return readArrayOfStrings(value).sort();
}
function legacyWordId(value: string, customWordKeys: Set<string> = new Set()): string | null {
  const key = value.trim().toLowerCase();
  const sourceKey = LEGACY_WORD_KEY_BY_ENGLISH[key] ?? key;
  return V51_WORD_IDS[sourceKey] ?? (customWordKeys.has(sourceKey) ? `custom:${sourceKey}` : null);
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
  const archive = readObject('hx_d_guest');
  const legacyState = Object.keys(readObject('he1')).length ? readObject('he1') : embeddedObject(archive.he1);
  const plus = Object.keys(readObject('he_plus')).length ? readObject('he_plus') : embeddedObject(archive.he_plus);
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

  // Preserve user-created PLUS words as custom vocabulary, never as fixed dictionary content.
  const customWordKeys = new Set<string>();
  const customWords = Array.isArray(plus.cw) ? plus.cw : [];
  for (const raw of customWords) {
    if (!Array.isArray(raw) || typeof raw[0] !== 'string' || typeof raw[1] !== 'string') continue;
    const english = raw[0].trim();
    const translation = raw[1].trim();
    if (!english || english.length > 100 || !translation || translation.length > 200) continue;
    const key = english.toLowerCase();
    if (customWordKeys.has(key)) continue;
    const emoji = typeof raw[2] === 'string' && raw[2].length <= 32 ? raw[2] : '';
    const ipa = typeof raw[3] === 'string' && raw[3].length <= 120 ? raw[3] : '';
    customWordKeys.add(key);
    items.push({
      domain: 'custom_vocabulary', source_key: `custom:${key}`,
      payload: { english, translation, emoji, ipa },
    });
  }

  // The v51 course path has 25 ordered lesson units and three distinct nodes per unit
  // (learn, practice, review): 75 zero-based path nodes in total. Preserve each node index.
  const legacyStars = legacyState.stars && typeof legacyState.stars === 'object' && !Array.isArray(legacyState.stars)
    ? legacyState.stars as Record<string, unknown> : {};
  const completedNodeCount = typeof legacyState.p === 'number' && Number.isInteger(legacyState.p)
    ? Math.max(0, Math.min(75, legacyState.p)) : 0;
  for (let index = 0; index < 75; index += 1) {
    const rawStars = legacyStars[String(index)];
    const stars = typeof rawStars === 'number' && Number.isInteger(rawStars) && rawStars >= 0 && rawStars <= 3
      ? rawStars : 0;
    if (index >= completedNodeCount && stars === 0) continue;
    const lessonId = `v51-path-node-${String(index).padStart(2, '0')}`;
    items.push({
      domain: 'lesson_node_progress', source_key: lessonId,
      payload: { content_revision: 'v51', status: 'completed', stars },
    });
  }

  // v51 stories: IDs are preserved verbatim in the extracted content manifest.
  const completedStories = new Set(uniqueIds(legacyState.rd2).filter((id) => V51_STORY_IDS.has(id)));
  const openedStories = new Set(uniqueIds(legacyState.read).filter((id) => V51_STORY_IDS.has(id)));
  for (const storyId of [...new Set([...openedStories, ...completedStories])].sort()) {
    const completed = completedStories.has(storyId);
    items.push({
      domain: 'story_progress', source_key: storyId,
      payload: { content_revision: 'v51', status: completed ? 'completed' : 'in_progress', last_position: 0 },
    });
  }

  // Completed dialogue IDs and favorites are accepted only when present in the v51 manifest.
  for (const dialogueId of uniqueIds(legacyState.dlg).filter((id) => V51_DIALOGUE_IDS.has(id))) {
    items.push({
      domain: 'dialogue_progress', source_key: dialogueId,
      payload: { content_revision: 'v51', status: 'completed', completion_count: 1 },
    });
  }
  for (const storyId of uniqueIds(legacyState.fav)
    .filter((value) => value.startsWith('st'))
    .map((value) => value.slice(2))
    .filter((id) => V51_STORY_IDS.has(id))) {
    items.push({ domain: 'content_favorite', source_key: storyId, payload: { content_type: 'story', content_revision: 'v51' } });
  }
  for (const dialogueId of uniqueIds(legacyState.favD).filter((id) => V51_DIALOGUE_IDS.has(id))) {
    items.push({ domain: 'content_favorite', source_key: dialogueId, payload: { content_type: 'dialogue', content_revision: 'v51' } });
  }

  // Learned words are mapped by the exact sourceKey recorded in the v51 dictionary.
  const mastery = legacyState.mx && typeof legacyState.mx === 'object' && !Array.isArray(legacyState.mx)
    ? legacyState.mx as Record<string, unknown> : {};
  const learnedKeys = uniqueIds(legacyState.learned);
  for (const key of learnedKeys) {
    const wordId = legacyWordId(key, customWordKeys);
    if (!wordId) continue;
    items.push({
      domain: 'vocabulary_learning', source_key: wordId,
      payload: { content_revision: 'v51', status: typeof mastery[key] === 'number' && mastery[key] >= 4 ? 'mastered' : 'known' },
    });
  }

  // The older PLUS scheduler used a 0..5 box and day offsets. Preserve only a
  // validated recovery snapshot; never translate it into the v51 SRS algorithm.
  const oldSrs = plus.srs && typeof plus.srs === 'object' && !Array.isArray(plus.srs)
    ? plus.srs as Record<string, unknown> : {};
  for (const [legacyWord, raw] of Object.entries(oldSrs).sort(([a], [b]) => a.localeCompare(b))) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const row = raw as Record<string, unknown>;
    const wordId = legacyWordId(legacyWord, customWordKeys);
    if (!wordId || typeof row.b !== 'number' || !Number.isInteger(row.b) || row.b < 0 || row.b > 5
      || typeof row.d !== 'number' || !Number.isFinite(row.d) || row.d <= 0 || Math.abs(row.d) > 8.64e15) continue;
    items.push({
      domain: 'legacy_srs_snapshot', source_key: wordId,
      payload: { legacy_algorithm: 'he-plus-box-v1', box: row.b, due_at: new Date(row.d).toISOString() },
    });
  }

  // Legacy favorite words use W keys; only exact v51 dictionary source keys are mapped.
  for (const key of uniqueIds(legacyState.fw)) {
    const wordId = legacyWordId(key);
    if (wordId) items.push({ domain: 'favorite', source_key: wordId, payload: {} });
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
function deduplicateItems(items: ImportItem[]): ImportItem[] {
  const unique = new Map<string, ImportItem>();
  for (const item of items) {
    const key = `${item.domain}:${item.source_key}`;
    const previous = unique.get(key);
    if (previous && JSON.stringify(previous.payload) !== JSON.stringify(item.payload)) {
      throw new Error(`Conflicting guest records were found for ${item.domain}; local data was retained.`);
    }
    if (!previous) unique.set(key, item);
  }
  return [...unique.values()].sort((a, b) =>
    a.domain.localeCompare(b.domain) || a.source_key.localeCompare(b.source_key)
  );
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
  const items = deduplicateItems(buildGuestItems());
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
      p_items: chunks[index] as unknown as Json, p_finalize: index === chunks.length - 1,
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
