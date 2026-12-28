/**
 * Content discovery and loading.
 *
 * Local JSON files are discovered by Vite at build time and imported lazily.
 * Adding a local file requires a rebuild/redeploy. Remote JSON is discovered
 * from a versioned manifest and can be updated without rebuilding the app.
 * Each file is isolated: a bad file creates an issue and does not abort peers.
 */
import { validateEntity } from '@/content/schemas/validate';
import { migrateContent } from '@/content/schemas/migrations';
import { createRegistry, registerFile, resolveRegistry, type ContentRegistry, type OrphanUnitInfo } from '@/content/manifest/registry';
import { parseContentManifest, type ContentManifestEntry } from '@/content/manifest/manifest';
import type { ContentFile } from '@/content/schemas/types';

type LocalModule = { default: unknown };
type LocalModuleLoader = () => Promise<LocalModule>;

export interface RemoteContentConfig {
  /** Base URL containing manifest.json and its relative content files. */
  baseUrl: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  concurrency?: number;
}

export interface LoadOptions {
  remote?: RemoteContentConfig;
  orphanUnitInfoById?: Record<string, OrphanUnitInfo>;
  signal?: AbortSignal;
}

export interface LoadResult {
  registry: ContentRegistry;
  sourceErrors: string[];
  manifest: { local: string[]; remote: string[] };
}

const localModules = import.meta.glob<LocalModule>(
  [
    '/src/content/units/**/*.json',
    '/src/content/lessons/**/*.json',
    '/src/content/stories/**/*.json',
    '/src/content/dialogues/**/*.json',
    '/src/content/vocabulary/**/*.json',
    '!/src/content/**/__test__/**',
    '!/src/content/manifest/**',
  ],
  { eager: false }
);

function refFromPath(path: string): string {
  return path.replace('/src/content/', '');
}

function pushIssues(result: LoadResult, ref: string, issues: Array<{ code: any; message: string; entityRef?: string; field?: string }>): void {
  for (const item of issues) result.registry.issues.push({ ...item, sourceRef: ref });
}

function addSourceError(result: LoadResult, message: string): void {
  result.sourceErrors.push(message);
  result.registry.issues.push({ code: 'SOURCE_UNAVAILABLE', message, sourceRef: 'content-source' });
}

function normalizeContent(raw: unknown, ref: string): { entity?: ContentFile; issues: Array<{ code: any; message: string; entityRef?: string; field?: string }> } {
  const migrated = migrateContent(raw);
  if (migrated.error) {
    return { issues: [{ code: 'SCHEMA_VERSION_UNSUPPORTED', message: `${ref}: ${migrated.error}`, entityRef: ref }] };
  }
  return validateEntity(migrated.value, ref);
}

async function loadLocal(result: LoadResult, signal?: AbortSignal): Promise<void> {
  // Generated build-time manifest: paths are discovered by Vite, but JSON
  // modules are evaluated only when the content loader runs.
  const entries = Object.entries(localModules)
    .map(([path, loader]) => ({ path, loader }))
    .sort((a, b) => a.path.localeCompare(b.path));
  result.manifest.local = entries.map(({ path }) => refFromPath(path));

  await Promise.all(entries.map(async ({ path, loader }) => {
    if (signal?.aborted) return;
    const ref = refFromPath(path);
    try {
      const mod = await loader();
      if (signal?.aborted) return;
      const normalized = normalizeContent(mod?.default, ref);
      pushIssues(result, ref, normalized.issues);
      if (normalized.entity) registerFile(result.registry, { file: normalized.entity, sourceRef: ref });
    } catch (error) {
      pushIssues(result, ref, [{ code: 'PARSE_FAILED', message: `unable to load local content file: ${(error as Error).message}`, entityRef: ref }]);
    }
  }));
}

async function fetchJson(url: string, config: RemoteContentConfig, signal?: AbortSignal): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs ?? 12000);
  const abortFromParent = () => controller.abort();
  signal?.addEventListener('abort', abortFromParent, { once: true });
  try {
    const response = await fetch(url, { headers: config.headers, signal: controller.signal });
    if (!response.ok) throw new Error(`request failed (${response.status})`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abortFromParent);
  }
}

async function mapWithConcurrency<T>(items: T[], concurrency: number, task: (item: T) => Promise<void>): Promise<void> {
  let cursor = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(concurrency, items.length || 1)) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      await task(items[index]);
    }
  });
  await Promise.all(workers);
}

async function loadRemote(result: LoadResult, config: RemoteContentConfig, signal?: AbortSignal): Promise<void> {
  const base = config.baseUrl.replace(/\\/$/, '');
  let rawManifest: unknown;
  try {
    rawManifest = await fetchJson(`${base}/manifest.json`, config, signal);
  } catch (error) {
    addSourceError(result, `remote manifest unavailable: ${(error as Error).message}`);
    return;
  }

  const parsed = parseContentManifest(rawManifest);
  parsed.errors.forEach((message) => addSourceError(result, message));
  if (!parsed.manifest) return;
  const entries = parsed.manifest.files;
  result.manifest.remote = entries.map((entry) => entry.path);

  let baseUrl: URL;
  try { baseUrl = new URL(`${base}/`); }
  catch { addSourceError(result, 'remote content base URL must be an absolute HTTP(S) URL'); return; }
  if (!['http:', 'https:'].includes(baseUrl.protocol)) {
    addSourceError(result, 'remote content base URL must use HTTP or HTTPS');
    return;
  }

  await mapWithConcurrency(entries, config.concurrency ?? 4, async (entry: ContentManifestEntry) => {
    if (signal?.aborted) return;
    const ref = `remote:${entry.path}`;
    try {
      const url = new URL(entry.path, baseUrl);
      if (url.origin !== baseUrl.origin || !url.href.startsWith(baseUrl.href)) {
        throw new Error('manifest path resolves outside the configured content source');
      }
      const raw = await fetchJson(url.toString(), config, signal);
      if (signal?.aborted) return;
      const normalized = normalizeContent(raw, ref);
      pushIssues(result, ref, normalized.issues);
      if (!normalized.entity) return;
      if (entry.id && entry.id !== normalized.entity.id) {
        pushIssues(result, ref, [{ code: 'INVALID_FIELD', message: `manifest id "${entry.id}" does not match content id "${normalized.entity.id}"`, entityRef: normalized.entity.id, field: 'id' }]);
        return;
      }
      if (entry.type && entry.type !== normalized.entity.type) {
        pushIssues(result, ref, [{ code: 'INVALID_FIELD', message: `manifest type "${entry.type}" does not match content type "${normalized.entity.type}"`, entityRef: normalized.entity.id, field: 'type' }]);
        return;
      }
      registerFile(result.registry, { file: normalized.entity, sourceRef: ref });
    } catch (error) {
      addSourceError(result, `${ref}: ${(error as Error).message}`);
    }
  });
}

export async function loadContent(options: LoadOptions = {}): Promise<LoadResult> {
  const result: LoadResult = { registry: createRegistry(), sourceErrors: [], manifest: { local: [], remote: [] } };
  await loadLocal(result, options.signal);
  if (options.remote && !options.signal?.aborted) await loadRemote(result, options.remote, options.signal);
  if (!options.signal?.aborted) resolveRegistry(result.registry, options.orphanUnitInfoById);
  return result;
}

export type { ContentFile };
