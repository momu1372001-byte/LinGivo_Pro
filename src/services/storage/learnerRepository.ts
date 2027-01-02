import type { LearnerStorageKeys } from './learnerStorage.ts';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface VersionedRecord<T> {
  schemaVersion: number;
  revision: number;
  updatedAt: string;
  payload: T;
}

export interface LearnerCodec<T> {
  schemaVersion: number;
  validate(value: unknown): value is T;
}

export class LearnerRepositoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LearnerRepositoryError';
  }
}

export class LearnerRepository<T> {
  private readonly storage: KeyValueStorage;
  private readonly key: string;
  private readonly codec: LearnerCodec<T>;
  private readonly now: () => Date;

  constructor(
    storage: KeyValueStorage,
    key: string,
    codec: LearnerCodec<T>,
    now: () => Date = () => new Date(),
  ) {
    this.storage = storage;
    this.key = key;
    this.codec = codec;
    this.now = now;
    if (!key.trim()) throw new LearnerRepositoryError('A storage key is required.');
    if (!Number.isInteger(codec.schemaVersion) || codec.schemaVersion < 1) {
      throw new LearnerRepositoryError('schemaVersion must be a positive integer.');
    }
  }

  read(): VersionedRecord<T> | null {
    const raw = this.storage.getItem(this.key);
    if (raw === null) return null;

    let record: unknown;
    try {
      record = JSON.parse(raw);
    } catch {
      throw new LearnerRepositoryError(`Stored learner data is not valid JSON (${this.key}).`);
    }

    if (!isVersionedRecord(record)) {
      throw new LearnerRepositoryError(`Stored learner data has an invalid envelope (${this.key}).`);
    }
    if (record.schemaVersion !== this.codec.schemaVersion) {
      throw new LearnerRepositoryError(
        `Unsupported schema version ${record.schemaVersion}; expected ${this.codec.schemaVersion} (${this.key}).`,
      );
    }
    if (!this.codec.validate(record.payload)) {
      throw new LearnerRepositoryError(`Stored learner data failed validation (${this.key}).`);
    }
    return record as VersionedRecord<T>;
  }

  write(payload: T): VersionedRecord<T> {
    if (!this.codec.validate(payload)) {
      throw new LearnerRepositoryError('Refusing to persist a payload that failed validation.');
    }

    const current = this.read();
    const next: VersionedRecord<T> = {
      schemaVersion: this.codec.schemaVersion,
      revision: (current?.revision ?? 0) + 1,
      updatedAt: this.now().toISOString(),
      payload,
    };

    try {
      this.storage.setItem(this.key, JSON.stringify(next));
    } catch {
      throw new LearnerRepositoryError(`Unable to persist learner data (${this.key}).`);
    }
    return next;
  }

  remove(): void {
    this.storage.removeItem(this.key);
  }
}

function isVersionedRecord(value: unknown): value is VersionedRecord<unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.schemaVersion === 'number' && Number.isInteger(record.schemaVersion)
    && typeof record.revision === 'number' && Number.isInteger(record.revision)
    && (record.revision as number) >= 1
    && typeof record.updatedAt === 'string'
    && typeof record.payload !== 'undefined';
}

/** Resolve a repository using the currently active learner's isolated namespace. */
export function createLearnerRepository<T>(
  storage: KeyValueStorage,
  keys: LearnerStorageKeys,
  domain: keyof LearnerStorageKeys,
  codec: LearnerCodec<T>,
  now?: () => Date,
): LearnerRepository<T> {
  return new LearnerRepository(storage, keys[domain], codec, now);
}
