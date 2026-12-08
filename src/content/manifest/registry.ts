/**
 * Content registry: receives validated content files from any source,
 * builds the unit → lesson graph, and reports (never silently swallows)
 * relationship problems.
 *
 * Behaviors required by the spec:
 * - Scenario A: a lesson referencing an existing unit id is attached to it automatically.
 * - Scenario B: a lesson referencing a missing unit becomes "orphaned"; if the
 *   lesson carries `metadata.unit` (title/level/order), the registry creates the
 *   unit from it — otherwise a clear validation issue is reported. No silent
 *   half-made units.
 * - Scenario C: registering a unit makes it available by level automatically.
 * - Duplicate ids and duplicate orders are reported as issues, first wins.
 */

import { collectionKeyForType as collectionKeyForTypeMap, type ContentCollectionKey, type ContentFile, type LessonContent, type UnitContent } from '../schemas/types.ts';
import type { ValidationIssue } from '../schemas/errors.ts';

export interface ContentIssue extends ValidationIssue {
  sourceRef?: string;
}

export interface UnitNode {
  unit: UnitContent;
  lessons: LessonContent[];
}

export interface ContentRegistry {
  units: UnitNode[];
  lessons: LessonContent[];
  stories: ContentFile[];
  dialogues: ContentFile[];
  vocabulary: ContentFile[];
  issues: ContentIssue[];
}

export interface OrphanUnitInfo {
  title: string;
  level?: string;
  order?: number;
  description?: string;
}

export interface RegisterInput {
  file: ContentFile;
  sourceRef: string;
  /** For Scenario B: explicit unit metadata for a lesson whose unit does not exist. */
  orphanUnitInfo?: OrphanUnitInfo;
}

function byOrder(a: { order: number }, b: { order: number }): number {
  return a.order - b.order;
}

export function createRegistry(): ContentRegistry {
  return { units: [], lessons: [], stories: [], dialogues: [], vocabulary: [], issues: [] };
}

// Units and lessons have dedicated registration paths; the generic
// collections only ever hold story/dialogue/vocabulary files.
function collectionOf(registry: ContentRegistry, key: ContentCollectionKey): ContentFile[] {
  switch (key) {
    case 'stories':
      return registry.stories;
    case 'dialogues':
      return registry.dialogues;
    case 'vocabulary':
      return registry.vocabulary;
    default:
      return [];
  }
}

function collectionKeyFor(file: ContentFile): ContentCollectionKey {
  return collectionKeyForTypeMap[file.type];
}

export function registerFile(registry: ContentRegistry, input: RegisterInput): void {
  const { file, sourceRef } = input;
  switch (file.type) {
    case 'unit':
      registerUnit(registry, file, sourceRef);
      return;
    case 'lesson': {
      if (registry.lessons.some((f) => f.id === file.id)) {
        registry.issues.push({
          code: 'DUPLICATE_ID',
          message: `lesson id "${file.id}" is already registered`,
          entityRef: file.id,
          sourceRef,
        });
        return;
      }
      registry.lessons.push(file);
      return;
    }
    default: {
      const collection = collectionOf(registry, collectionKeyFor(file));
      if (collection.some((f) => f.id === file.id)) {
        registry.issues.push({
          code: 'DUPLICATE_ID',
          message: `${file.type} id "${file.id}" is already registered`,
          entityRef: file.id,
          sourceRef,
        });
        return;
      }
      collection.push(file);
    }
  }
}

function registerUnit(registry: ContentRegistry, unit: UnitContent, sourceRef: string): void {
  const duplicate = registry.units.find((n) => n.unit.id === unit.id);
  if (duplicate) {
    registry.issues.push({
      code: 'DUPLICATE_ID',
      message: `unit id "${unit.id}" is already registered`,
      entityRef: unit.id,
      sourceRef,
    });
    return;
  }
  registry.units.push({ unit, lessons: [] });
}

/**
 * Resolve all lesson → unit relationships. Call once after all files are
 * registered, then units and lessons are ordered and graph-complete.
 */
export function resolveRegistry(registry: ContentRegistry, orphanUnitInfoById: Record<string, OrphanUnitInfo> = {}): void {
  const unitById = new Map(registry.units.map((n) => [n.unit.id, n]));

  const sortedLessons = [...registry.lessons].sort(byOrder);
  for (const lesson of sortedLessons) {
    let node = unitById.get(lesson.unitId);
    if (!node) {
      const info = orphanUnitInfoById[lesson.unitId];
      if (info && info.title) {
        node = {
          unit: {
            schemaVersion: 1,
            type: 'unit',
            id: lesson.unitId,
            title: info.title,
            description: info.description,
            level: (info.level as UnitContent['level']) ?? lesson.level,
            order: info.order ?? lesson.order,
          },
          lessons: [],
        };
        registry.units.push(node);
        unitById.set(node.unit.id, node);
        registry.issues.push({
          code: 'MISSING_RELATION',
          message: `unit "${lesson.unitId}" was missing and was created from lesson-supplied unit metadata`,
          entityRef: lesson.unitId,
          sourceRef: lesson.id,
        });
      } else {
        registry.issues.push({
          code: 'MISSING_RELATION',
          message: `lesson "${lesson.id}" references missing unit "${lesson.unitId}" and no unit metadata was supplied; lesson is skipped`,
          entityRef: lesson.id,
          field: 'unitId',
          sourceRef: lesson.id,
        });
        continue;
      }
    }
    node.lessons.push(lesson);
  }

  const kept = sortedLessons.filter((l) => unitById.has(l.unitId));
  registry.lessons.length = 0;
  registry.lessons.push(...kept);

  for (const node of registry.units) {
    node.lessons.sort(byOrder);
    const seen = new Set<number>();
    for (const lesson of node.lessons) {
      if (seen.has(lesson.order)) {
        registry.issues.push({
          code: 'INVALID_FIELD',
          message: `duplicate order ${lesson.order} in unit "${node.unit.id}" (lesson "${lesson.id}")`,
          entityRef: lesson.id,
          field: 'order',
        });
      }
      seen.add(lesson.order);
    }
  }

  registry.units.sort((a, b) => byOrder(a.unit, b.unit));
}

/** Group units by learning level for level-based navigation. */
export function unitsByLevel(registry: ContentRegistry): Record<string, UnitNode[]> {
  const out: Record<string, UnitNode[]> = {};
  for (const node of registry.units) {
    (out[node.unit.level] ??= []).push(node);
  }
  return out;
}

export { collectionKeyForTypeMap as collectionKeyForType };
