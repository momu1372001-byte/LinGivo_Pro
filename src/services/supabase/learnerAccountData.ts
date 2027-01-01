import { getSupabaseClient } from './client';

export type LingivoUiLocale = 'ar' | 'en' | 'fr' | 'es' | 'tr';

export interface LearnerAccountSettings {
  displayName: string;
  uiLocale: LingivoUiLocale;
  timeZone: string;
  preferences: Record<string, unknown>;
}

const supportedLocales = new Set<LingivoUiLocale>(['ar', 'en', 'fr', 'es', 'tr']);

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

  const displayName = settings.displayName.trim().slice(0, 80);
  const timeZone = settings.timeZone.trim() || 'UTC';
  const uiLocale = normalizeLocale(settings.uiLocale);
  const preferences = normalizePreferences(settings.preferences);

  const [profileResult, preferencesResult] = await Promise.all([
    client.from('profiles').upsert({ id: userId, display_name: displayName }, { onConflict: 'id' }),
    client.from('user_preferences').upsert({
      user_id: userId,
      preferences,
      time_zone: timeZone,
      ui_locale: uiLocale,
    }, { onConflict: 'user_id' }),
  ]);

  if (profileResult.error) throw profileResult.error;
  if (preferencesResult.error) throw preferencesResult.error;
}
