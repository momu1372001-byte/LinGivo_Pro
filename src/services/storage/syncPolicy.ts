export interface SyncMutation {
  id: string;
  learnerId: string;
  domain: string;
  idempotencyKey: string;
  baseRevision: number;
  createdAt: string;
  payload: unknown;
}

export interface RemoteSnapshot {
  revision: number;
  updatedAt: string;
  payload: unknown;
}

export type SyncDecision =
  | { kind: 'apply'; reason: 'remote-unchanged' | 'remote-missing' }
  | { kind: 'already-applied'; reason: 'same-idempotency-key' }
  | { kind: 'conflict'; reason: 'remote-changed'; localBaseRevision: number; remoteRevision: number };

/**
 * Conservative conflict policy: never silently overwrite a newer remote record.
 * Domain-specific merge rules belong in the owning repository, not this transport contract.
 */
export function decideSync(
  mutation: SyncMutation,
  remote: RemoteSnapshot | null,
  appliedIdempotencyKeys: ReadonlySet<string> = new Set(),
): SyncDecision {
  if (appliedIdempotencyKeys.has(mutation.idempotencyKey)) {
    return { kind: 'already-applied', reason: 'same-idempotency-key' };
  }
  if (!remote) return { kind: 'apply', reason: 'remote-missing' };
  if (remote.revision === mutation.baseRevision) {
    return { kind: 'apply', reason: 'remote-unchanged' };
  }
  return {
    kind: 'conflict',
    reason: 'remote-changed',
    localBaseRevision: mutation.baseRevision,
    remoteRevision: remote.revision,
  };
}

export interface RetryPolicy {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

export function retryDelayMs(attempt: number, policy: RetryPolicy): number {
  if (!Number.isInteger(attempt) || attempt < 1) throw new Error('attempt must be a positive integer.');
  if (!Number.isInteger(policy.maxAttempts) || policy.maxAttempts < 1
    || !Number.isFinite(policy.baseDelayMs) || policy.baseDelayMs < 0
    || !Number.isFinite(policy.maxDelayMs) || policy.maxDelayMs < 0) {
    throw new Error('Invalid retry policy.');
  }
  if (attempt > policy.maxAttempts) return 0;
  return Math.min(policy.baseDelayMs * (2 ** (attempt - 1)), policy.maxDelayMs);
}

export function shouldRetry(attempt: number, policy: RetryPolicy): boolean {
  return Number.isInteger(attempt) && attempt >= 1 && attempt < policy.maxAttempts;
}
