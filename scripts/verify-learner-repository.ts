import assert from 'node:assert/strict';
import { LearnerRepository, LearnerRepositoryError } from '../src/services/storage/learnerRepository.ts';
import { decideSync, retryDelayMs, shouldRetry } from '../src/services/storage/syncPolicy.ts';

const values = new Map<string, string>();
const storage = {
  getItem(key: string) { return values.get(key) ?? null; },
  setItem(key: string, value: string) { values.set(key, value); },
  removeItem(key: string) { values.delete(key); },
};
type LearnerState = { xp: number };
const codec = { schemaVersion: 1, validate: (value: unknown): value is LearnerState =>
  typeof value === 'object' && value !== null && Number.isInteger((value as LearnerState).xp) && (value as LearnerState).xp >= 0 };
const fixedDate = () => new Date('2027-01-01T00:00:00.000Z');
const repository = new LearnerRepository(storage, 'learner.test', codec, fixedDate);

assert.equal(repository.read(), null);
const first = repository.write({ xp: 10 });
assert.equal(first.revision, 1);
assert.equal(repository.read()?.payload.xp, 10);
const second = repository.write({ xp: 15 });
assert.equal(second.revision, 2, 'writes increment the record revision');
assert.equal(repository.read()?.updatedAt, '2027-01-01T00:00:00.000Z');
assert.throws(() => repository.write({ xp: -1 }), LearnerRepositoryError);
repository.remove();
assert.equal(repository.read(), null);

values.set('learner.test', '{broken');
assert.throws(() => repository.read(), LearnerRepositoryError);
values.set('learner.test', JSON.stringify({ schemaVersion: 9, revision: 1, updatedAt: fixedDate().toISOString(), payload: { xp: 1 } }));
assert.throws(() => repository.read(), LearnerRepositoryError);

const mutation = { id: 'm1', learnerId: 'u1', domain: 'progress', idempotencyKey: 'idem-1', baseRevision: 4, createdAt: fixedDate().toISOString(), payload: { xp: 2 } };
assert.equal(decideSync(mutation, null).kind, 'apply');
assert.equal(decideSync(mutation, { revision: 4, updatedAt: fixedDate().toISOString(), payload: {} }).kind, 'apply');
assert.equal(decideSync(mutation, { revision: 5, updatedAt: fixedDate().toISOString(), payload: {} }).kind, 'conflict');
assert.equal(decideSync(mutation, null, new Set(['idem-1'])).kind, 'already-applied');
const policy = { maxAttempts: 4, baseDelayMs: 250, maxDelayMs: 1000 };
assert.equal(retryDelayMs(1, policy), 250);
assert.equal(retryDelayMs(3, policy), 1000);
assert.equal(retryDelayMs(4, policy), 1000);
assert.equal(shouldRetry(3, policy), true);
assert.equal(shouldRetry(4, policy), false);

console.log('Learner repository and sync policy checks passed.');
