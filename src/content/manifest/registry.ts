/** Content registry: identity, relationship resolution, and stable ordering. */
import {
  collectionKeyForType as collectionKeyForTypeMap,
  type ContentCollectionKey,
  type ContentFile,
  type ContentLevel,
  type LessonContent,
  type UnitContent,
} from '../schemas/types.ts';
import type { ValidationIssue } from '../schemas/errors';

export interface ContentIssue extends ValidationIssue { sourceRef?: string; }
export interface UnitNode { unit: UnitContent; lessons: LessonContent[]; }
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
  level?: ContentLevel;
  order?: number;
  description?: string;
}
export interface RegisterInput {
  file: ContentFile;
  sourceRef: string;
  orphanUnitInfo?: OrphanUnitInfo;
}
function byOrder(a: { order: number }, b: { order: number }): number {
  return a.order - b.order;
}
export function createRegistry(): ContentRegistry {
  return { units: [], lessons: [], stories: [], dialogues: [], vocabulary: [], issues: [] };
}
function collectionOf(registry: ContentRegistry, key: ContentCollectionKey): ContentFile[] {
  switch (key) {
    case 'stories': return registry.stories;
    case 'dialogues': return registry.dialogues;
    case 'vocabulary': return registry.vocabulary;
    default: return [];
  }
}
function collectionKeyFor(file: ContentFile): ContentCollectionKey {
  return collectionKeyForTypeMap[file.type];
}
function hasId(registry: ContentRegistry, id: string): boolean {
  return registry.units.some((node) => node.unit.id === id) ||
    registry.lessons.some((item) => item.id === id) ||
    registry.stories.some((item) => item.id === id) ||
    registry.dialogues.some((item) => item.id === id) ||
    registry.vocabulary.some((item) => item.id === id);
}
export function registerFile(registry: ContentRegistry, input: RegisterInput): void {
  const { file, sourceRef } = input;
  if (hasId(registry, file.id)) {
    registry.issues.push({
      code: 'DUPLICATE_ID',
      message: `content id "${file.id}" is already registered; duplicate from ${sourceRef} was ignored`,
      entityRef: file.id,
      sourceRef,
    });
    return;
  }
  switch (file.type) {
    case 'unit':
      registry.units.push({ unit: file, lessons: [] });
      return;
    case 'lesson':
      registry.lessons.push(file);
      return;
    default:
      collectionOf(registry, collectionKeyFor(file)).push(file);
  }
}
function unitInfoFromLesson(lesson: LessonContent, supplied?: OrphanUnitInfo): OrphanUnitInfo | undefined {
  if (supplied?.title) return supplied;
  const metadata = lesson.metadata?.unit;
  if (typeof metadata !== 'object' || metadata === null || Array.isArray(metadata)) return undefined;
  const candidate = metadata as Record<string, unknown>;
  if (typeof candidate.title !== 'string' || !candidate.title.trim()) return undefined;
  return {
    title: candidate.title,
    description: typeof candidate.description === 'string' ? candidate.description : undefined,
    level: typeof candidate.level === 'string' && ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(candidate.level)
      ? candidate.level as ContentLevel : lesson.level,
    order: typeof candidate.order === 'number' && Number.isFinite(candidate.order) ? candidate.order : lesson.order,
  };
}

/** Resolve lesson → unit links after all sources have been registered. */
export function resolveRegistry(registry: ContentRegistry, orphanUnitInfoById: Record<string, OrphanUnitInfo> = {}): void {
  const unitById = new Map(registry.units.map((node) => [node.unit.id, node]));
  const sortedLessons = [...registry.lessons].sort(byOrder);
  const keptLessons: LessonContent[] = [];

  for (const lesson of sortedLessons) {
    let node = unitById.get(lesson.unitId);
    if (!node) {
      const info = unitInfoFromLesson(lesson, orphanUnitInfoById[lesson.unitId]);
      if (!info) {
        registry.issues.push({
          code: 'MISSING_RELATION',
          message: `lesson "${lesson.id}" references missing unit "${lesson.unitId}" and has no metadata.unit definition; lesson is skipped`,
          entityRef: lesson.id,
          field: 'unitId',
          sourceRef: lesson.id,
        });
        continue;
      }
      node = {
        unit: {
          schemaVersion: 1,
          type: 'unit',
          id: lesson.unitId,
          title: info.title,
          description: info.description,
          level: info.level ?? lesson.level,
          order: info.order ?? lesson.order,
        },
        lessons: [],
      };
      registry.units.push(node);
      unitById.set(node.unit.id, node);
    }
    node.lessons.push(lesson);
    keptLessons.push(lesson);
  }

  registry.lessons = keptLessons;
  for (const node of registry.units) {
    node.lessons.sort(byOrder);
    const seenOrders = new Set<number>();
    for (const lesson of node.lessons) {
      if (seenOrders.has(lesson.order)) {
        registry.issues.push({
          code: 'INVALID_FIELD',
          message: `duplicate order ${lesson.order} in unit "${node.unit.id}" (lesson "${lesson.id}")`,
          entityRef: lesson.id,
          field: 'order',
        });
      }
      seenOrders.add(lesson.order);
    }

    // Unit lesson lists are optional indexes. If supplied, validate references
    // without making the list the sole source of truth for lesson membership.
    for (const lessonId of node.unit.lessons ?? []) {
      const lesson = registry.lessons.find((item) => item.id === lessonId);
      if (!lesson) {
        registry.issues.push({
          code: 'MISSING_RELATION',
          message: `unit "${node.unit.id}" lists missing lesson "${lessonId}"`,
          entityRef: node.unit.id,
          field: 'lessons',
        });
      } else if (lesson.unitId !== node.unit.id) {
        registry.issues.push({
          code: 'MISSING_RELATION',
          message: `unit "${node.unit.id}" lists lesson "${lessonId}" which references unit "${lesson.unitId}"`,
          entityRef: lessonId,
          field: 'unitId',
        });
      }
    }
  }
  registry.units.sort((a, b) => byOrder(a.unit, b.unit));
}
export function unitsByLevel(registry: ContentRegistry): Record<string, UnitNode[]> {
  const out: Record<string, UnitNode[]> = {};
  for (const node of registry.units) (out[node.unit.level] ??= []).push(node);
  return out;
}
export { collectionKeyForTypeMap as collectionKeyForType };
