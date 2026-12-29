import { CONTENT_SCHEMA_VERSION, type ContentFile } from './types';

type ContentRecord = Record<string, unknown>;
export type ContentMigration = (input: ContentRecord) => ContentRecord;

const migrations = new Map<number, ContentMigration>();

/**
 * Register a one-version-at-a-time migration. A migration registered at
 * version N converts schema N into N+1. Keeping this registry explicit avoids
 * silently guessing how historical content should be transformed.
 */
export function registerContentMigration(fromVersion: number, migrate: ContentMigration): void {
  if (!Number.isInteger(fromVersion) || fromVersion < 1) {
    throw new Error('migration source version must be a positive integer');
  }
  if (migrations.has(fromVersion)) {
    throw new Error(`content migration from version ${fromVersion} is already registered`);
  }
  migrations.set(fromVersion, migrate);
}

export function migrateContent(raw: unknown): { value?: ContentRecord; error?: string } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { error: 'content entity must be a JSON object' };
  }

  let value = { ...(raw as ContentRecord) };
  let version = value.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    return { error: 'content.schemaVersion must be an integer' };
  }
  if (version > CONTENT_SCHEMA_VERSION) {
    return { error: `content schema version ${version} is newer than supported version ${CONTENT_SCHEMA_VERSION}` };
  }
  if (version < 1) return { error: `content schema version ${version} is invalid` };

  while (version < CONTENT_SCHEMA_VERSION) {
    const migration = migrations.get(version);
    if (!migration) return { error: `no content migration is registered for schema version ${version}` };
    try {
      value = migration(value);
    } catch (error) {
      return { error: `content migration from version ${version} failed: ${(error as Error).message}` };
    }
    version += 1;
    value.schemaVersion = version;
  }
  return { value };
}

export function migrateAndCastContent<T extends ContentFile = ContentFile>(raw: unknown): { value?: T; error?: string } {
  const result = migrateContent(raw);
  return result.error ? { error: result.error } : { value: result.value as T };
}
