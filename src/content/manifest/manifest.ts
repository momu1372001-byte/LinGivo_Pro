import type { ContentFile } from '@/content/schemas/types';

export const CONTENT_MANIFEST_VERSION = 1 as const;

export interface ContentManifestEntry {
  path: string;
  id?: string;
  type?: ContentFile['type'];
  order?: number;
}

export interface ContentManifest {
  schemaVersion: number;
  files: ContentManifestEntry[];
}

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Paths in a remote manifest are relative to its configured base URL. */
export function isSafeManifestPath(path: string): boolean {
  if (!path || path.trim() !== path || path.startsWith('/') || path.startsWith('\\')) return false;
  if (/^[a-z][a-z\d+.-]*:/i.test(path) || path.includes('\\')) return false;
  const segments = path.split('/');
  return segments.every((segment) => segment.length > 0 && segment !== '.' && segment !== '..');
}

/**
 * Accepts the original { files: string[] } format and the richer
 * { schemaVersion, files: [{ path, id?, type?, order? }] } format.
 * Unknown properties are intentionally retained on content entities, not
 * interpreted by the manifest parser.
 */
export function parseContentManifest(raw: unknown): { manifest?: ContentManifest; errors: string[] } {
  if (!isRecord(raw)) return { errors: ['manifest must be a JSON object'] };
  const version = raw.schemaVersion ?? CONTENT_MANIFEST_VERSION;
  if (version !== CONTENT_MANIFEST_VERSION) {
    return { errors: [`manifest schemaVersion must be ${CONTENT_MANIFEST_VERSION}`] };
  }
  if (!Array.isArray(raw.files)) return { errors: ['manifest.files must be an array'] };

  const files: ContentManifestEntry[] = [];
  const seen = new Set<string>();
  const errors: string[] = [];
  raw.files.forEach((item, index) => {
    const entry = typeof item === 'string' ? { path: item } : item;
    if (!isRecord(entry) || typeof entry.path !== 'string' || !isSafeManifestPath(entry.path)) {
      errors.push(`manifest.files[${index}] has an invalid relative path`);
      return;
    }
    if (seen.has(entry.path)) {
      errors.push(`manifest contains duplicate path "${entry.path}"`);
      return;
    }
    seen.add(entry.path);
    if (entry.id !== undefined && typeof entry.id !== 'string') {
      errors.push(`manifest.files[${index}].id must be a string`);
      return;
    }
    if (entry.type !== undefined && !['unit', 'lesson', 'story', 'dialogue', 'vocabulary-pack'].includes(String(entry.type))) {
      errors.push(`manifest.files[${index}].type is unsupported`);
      return;
    }
    if (entry.order !== undefined && typeof entry.order !== 'number') {
      errors.push(`manifest.files[${index}].order must be a number`);
      return;
    }
    files.push({
      path: entry.path,
      ...(typeof entry.id === 'string' ? { id: entry.id } : {}),
      ...(typeof entry.type === 'string' ? { type: entry.type as ContentFile['type'] } : {}),
      ...(typeof entry.order === 'number' ? { order: entry.order } : {}),
    });
  });

  return { manifest: { schemaVersion: CONTENT_MANIFEST_VERSION, files }, errors };
}
