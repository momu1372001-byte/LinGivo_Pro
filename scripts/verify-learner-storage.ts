import assert from 'node:assert/strict';
import { getLearnerStorageKeys, readScopedValue, setActiveLearnerId, writeScopedValue } from '../src/services/storage/learnerStorage.ts';

setActiveLearnerId(null);
const guest = getLearnerStorageKeys();
const accountA = getLearnerStorageKeys('account-a');
const accountB = getLearnerStorageKeys('account-b');

assert.notEqual(guest.state, accountA.state);
assert.notEqual(accountA.state, accountB.state);
assert.notEqual(accountA.profile, accountB.profile);
assert.notEqual(accountA.activityLog, accountB.activityLog);
assert.notEqual(accountA.customVocabulary, accountB.customVocabulary, 'custom vocabulary must be isolated per account');
assert.notEqual(guest.customVocabulary, accountA.customVocabulary, 'guest custom vocabulary must not leak into an account namespace');
assert.ok(guest.state.endsWith('.guest'));
assert.ok(accountA.state.includes('user.account-a'));
setActiveLearnerId('account-a');
assert.equal(getLearnerStorageKeys().state, accountA.state, 'active identity selects the account namespace');
setActiveLearnerId('account-b');
assert.equal(getLearnerStorageKeys().state, accountB.state, 'switching identities changes the namespace');
setActiveLearnerId(null);

const values = new Map<string, string>([['he1', '{"xp":10}']]);
const storage = {
  getItem(key: string) { return values.get(key) ?? null; },
  setItem(key: string, value: string) { values.set(key, value); },
};

assert.equal(readScopedValue(storage, guest.state, 'he1'), '{"xp":10}');
assert.equal(readScopedValue(storage, accountA.state, 'he1'), null, 'account data must never fall back to guest legacy state');
writeScopedValue(storage, accountA.state, '{"xp":20}');
assert.equal(readScopedValue(storage, accountA.state), '{"xp":20}');
assert.equal(readScopedValue(storage, guest.state, 'he1'), '{"xp":10}');

console.log('Learner storage namespace checks passed.');
