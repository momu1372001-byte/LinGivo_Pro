/**
 * Content loading: discovers JSON from local bundled files and/or a remote
 * source (configurable base URL — Supabase Storage or a content API), then
 * registers everything into one registry.
 *
 * Remote mode makes content updatable after deployment without a rebuild:
 * the app fetches a manifest listing JSON file paths, then fetches each file.
 * Any single failed file is reported as an issue, not a crash.
 */

import { parseAndValidate } from '@/content/schemas/validate';
import { createRegistry, registerFile, resolveRegistry, type ContentRegistry, type OrphanUnitInfo } from '@/content/manifest/registry';
import type { ContentFile } from '@/content/schemas/types';

export interface RemoteContentConfig {
  /** Base URL that hosts `manifest.json` and the JSON files it lists. */
  baseUrl: string;
  /** Optional function-level headers (e.g. Supabase Storage signed params). */
  headers?: Record<string, string>;
}

export interface LoadOptions {
  /** Explicit remote source; when omitted only bundled local content is used. */
  remote?: RemoteContentConfig;
  /** Unit metadata for lessons whose unit does not exist (Scenario B). */
  orphanUnitInfoById?: Record<string, OrphanUnitInfo>;
}

export interface LoadResult {
  registry: ContentRegistry;
  sourceErrors: string[];
}

// Local bundled content: import.meta.glob over content JSON directories.
// Adding a file to any of these directories makes it available after rebuild.
// __test__ directories hold fixtures for scripts/verify-content.ts and are
// deliberately excluded from production discovery.
const localModules = import.meta.glob<{ default: unknown }>(
  [
    '/src/content/units/**/*.json',
    '/src/content/lessons/**/*.json',
    '/src/content/stories/**/*.json',
    '/src/content/dialogues/**/*.json',
    '/src/content/vocabulary/**/*.json',
    '!/src/content/**/__test__/**',
  ],
  { eager: true }
);

function refFromPath(path: string): string {
  return path.replace('/src/content/', '');
}

function collectLocalIssues(result: LoadResult, ref: string, issues: ReturnType<typeof parseAndValidate>['issues']): void {
  for (const iss of issues) {
    result.registry.issues.push({ ...iss, sourceRef: ref });
  }
}

function loadLocal(result: LoadResult): void {
  for (const [path, mod] of Object.entries(localModules)) {
    const ref = refFromPath(path);
    const raw = mod?.default;
    const text = typeof raw === 'string' ? raw : JSON.stringify(raw);
    const { entity, issues } = validateEntitySafe(text, ref);
    collectLocalIssues(result, ref, issues);
    if (entity) {
      registerFile(result.registry, { file: entity, sourceRef: ref });
    }
  }
}

function validateEntitySafe(text: string, ref: string): ReturnType<typeof parseAndValidate> {
  try {
    return parseAndValidate(text, ref);
  } catch {
    return { issues: [{ code: 'PARSE_FAILED' as const, message: `unreadable content in ${ref}`, entityRef: ref }] };
  }
}

async function fetchRemoteManifest(config: RemoteContentConfig): Promise<string[]> {
  const url = `${config.baseUrl.replace(/\/$/, '')}/manifest.json`;
  const res = await fetch(url, { headers: config.headers });
  if (!res.ok) throw new Error(`manifest request failed (${res.status})`);
  const body = (await res.json()) as { files?: unknown };
  if (!Array.isArray(body.files) || body.files.some((f) => typeof f !== 'string')) {
    throw new Error('manifest.json must be { files: string[] }');
  }
  return body.files;
}

async function loadRemote(result: LoadResult, config: RemoteContentConfig): Promise<void> {
  let files: string[];
  try {
    files = await fetchRemoteManifest(config);
  } catch (err) {
    result.sourceErrors.push(`remote manifest unavailable: ${(err as Error).message}`);
    return;
  }

  await Promise.all(
    files.map(async (rel) => {
      const ref = `remote:${rel}`;
      try {
        const res = await fetch(`${config.baseUrl.replace(/\/$/, '')}/${rel}`, { headers: config.headers });
        if (!res.ok) {
          result.sourceErrors.push(`${ref}: request failed (${res.status})`);
          return;
        }
        const text = await res.text();
        const { entity, issues } = validateEntitySafe(text, ref);
        collectLocalIssues(result, ref, issues);
        if (entity) registerFile(result.registry, { file: entity, sourceRef: ref });
      } catch (err) {
        result.sourceErrors.push(`${ref}: ${(err as Error).message}`);
      }
    })
  );
}

/** Load local + optional remote content into a fully resolved registry. */
export async function loadContent(options: LoadOptions = {}): Promise<LoadResult> {
  const result: LoadResult = { registry: createRegistry(), sourceErrors: [] };

  loadLocal(result);
  if (options.remote) {
    await loadRemote(result, options.remote);
  }

  resolveRegistry(result.registry, options.orphanUnitInfoById);
  return result;
}

export type { ContentFile };
