import { getSupabaseClient } from './client';
import type { Json } from './database.types';

export type LingivoUiLocale = 'ar' | 'en' | 'fr' | 'es' | 'tr';

export interface LearnerAccountSettings {
  displayName: string;
  uiLocale: LingivoUiLocale;
  timeZone: string;
  preferences: Record<string, unknown>;
}

const supportedLocales = new Set<LingivoUiLocale>(['ar', 'en', 'fr', 'es', 'tr']);

const pendingSettingsKey = (userId: string) =>
  `lingivo.account-settings.pending.v1.user.${encodeURIComponent(userId)}`;

function normalizeSettings(settings: LearnerAccountSettings): LearnerAccountSettings {
  return {
    displayName: settings.displayName.trim().slice(0, 80),
    uiLocale: normalizeLocale(settings.uiLocale),
    timeZone: settings.timeZone.trim() || 'UTC',
    preferences: normalizePreferences(settings.preferences),
  };
}

function savePendingSettings(userId: string, settings: LearnerAccountSettings): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(pendingSettingsKey(userId), JSON.stringify(settings)); }
  catch { /* A blocked storage backend must not prevent an immediate cloud write. */ }
}

async function writeSettings(userId: string, settings: LearnerAccountSettings): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const [profileResult, preferencesResult] = await Promise.all([
    client.from('profiles').upsert({ id: userId, display_name: settings.displayName }, { onConflict: 'id' }),
    client.from('user_preferences').upsert({
      user_id: userId,
      preferences: settings.preferences as unknown as Exclude<Json, null>,
      time_zone: settings.timeZone,
      ui_locale: settings.uiLocale,
    }, { onConflict: 'user_id' }),
  ]);
  if (profileResult.error) throw profileResult.error;
  if (preferencesResult.error) throw preferencesResult.error;
}

function normalizeLocale(value: unknown): LingivoUiLocale {
  return typeof value === 'string' && supportedLocales.has(value as LingivoUiLocale)
    ? value as LingivoUiLocale
    : 'ar';
}

function normalizePreferences(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

/**
 * Loads only non-economic account settings. XP, coins, inventory and entitlements
 * are intentionally excluded because local client snapshots are not authoritative.
 */
export async function loadLearnerAccountSettings(userId: string): Promise<LearnerAccountSettings | null> {
  if (!userId) throw new Error('A learner user id is required.');
  const client = getSupabaseClient();
  if (!client) return null;

  const [profileResult, preferencesResult] = await Promise.all([
    client.from('profiles').select('display_name').eq('id', userId).maybeSingle(),
    client.from('user_preferences').select('preferences,time_zone,ui_locale').eq('user_id', userId).maybeSingle(),
  ]);

  if (profileResult.error) throw profileResult.error;
  if (preferencesResult.error) throw preferencesResult.error;

  const profile = profileResult.data;
  const preferences = preferencesResult.data;
  if (!profile && !preferences) return null;

  return {
    displayName: typeof profile?.display_name === 'string' ? profile.display_name : '',
    uiLocale: normalizeLocale(preferences?.ui_locale),
    timeZone: typeof preferences?.time_zone === 'string' && preferences.time_zone.trim()
      ? preferences.time_zone
      : 'UTC',
    preferences: normalizePreferences(preferences?.preferences),
  };
}

/** Saves profile and preference records under the current authenticated user's RLS scope. */
export async function saveLearnerAccountSettings(
  userId: string,
  settings: LearnerAccountSettings,
): Promise<void> {
  if (!userId) throw new Error('A learner user id is required.');
  const client = getSupabaseClient();
  if (!client) return;

  const normalized = normalizeSettings(settings);
  savePendingSettings(userId, normalized);
  await writeSettings(userId, normalized);
  if (typeof window !== 'undefined') {
    const raw = window.localStorage.getItem(pendingSettingsKey(userId));
    if (raw === JSON.stringify(normalized)) window.localStorage.removeItem(pendingSettingsKey(userId));
  }
}


/** Retries the last complete settings snapshot after authentication/network recovery. */
export async function retryLearnerAccountSettings(userId: string): Promise<void> {
  if (!userId || typeof window === 'undefined') return;
  const raw = window.localStorage.getItem(pendingSettingsKey(userId));
  if (!raw) return;
  let pending: LearnerAccountSettings;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return;
    const record = value as Record<string, unknown>;
    pending = normalizeSettings({
      displayName: typeof record.displayName === 'string' ? record.displayName : '',
      uiLocale: normalizeLocale(record.uiLocale),
      timeZone: typeof record.timeZone === 'string' ? record.timeZone : 'UTC',
      preferences: normalizePreferences(record.preferences),
    });
  } catch { return; }
  await writeSettings(userId, pending);
  if (window.localStorage.getItem(pendingSettingsKey(userId)) === raw) {
    window.localStorage.removeItem(pendingSettingsKey(userId));
  }
}
