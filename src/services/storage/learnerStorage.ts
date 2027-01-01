/**
 * Stable, isolated local-storage namespaces for learner-owned data.
 *
 * Guest state is intentionally distinct from each authenticated account.
 * Legacy unscoped keys are only eligible as a one-time read fallback for
 * the guest namespace; they are never used to seed an authenticated account.
 */
export interface LearnerStorageKeys {
  state: string;
  profile: string;
  activityLog: string;
  preferences: string;
}

export function getLearnerStorageKeys(userId?: string | null): LearnerStorageKeys {
  const scope = userId ? `user.${encodeURIComponent(userId)}` : 'guest';
  return {
    state: `lingivo.learner-state.v2.${scope}`,
    profile: `lingivo.profile.v2.${scope}`,
    activityLog: `lingivo.activity-log.v1.${scope}`,
    preferences: `lingivo.preferences.v1.${scope}`,
  };
}

export function readScopedValue(
  storage: Pick<Storage, 'getItem'>,
  key: string,
  legacyGuestKey?: string,
): string | null {
  const current = storage.getItem(key);
  if (current !== null || !legacyGuestKey) return current;
  return storage.getItem(legacyGuestKey);
}

export function writeScopedValue(
  storage: Pick<Storage, 'setItem'>,
  key: string,
  value: string,
): void {
  storage.setItem(key, value);
}
