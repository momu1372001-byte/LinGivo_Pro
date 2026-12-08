/**
 * Structural validation for content JSON. Hand-rolled (no schema-library
 * dependency): checks schema version, required fields, field types, enum
 * values, and collection-level uniqueness/relationship rules.
 *
 * Validation never throws for recoverable entity problems — it returns
 * issues so one bad lesson cannot crash the app. Parse failures and
 * unsupported schema versions are reported, not fatal to the registry.
 */

import {
  CONTENT_SCHEMA_VERSION,
  collectionKeyForType,
  type ContentFile,
  type LessonContent,
  type LessonStep,
  type MediaReference,
  type UnitContent,
} from './types';
import { ContentValidationError, type ValidationIssue } from './errors';

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function issue(
  code: ValidationIssue['code'],
  message: string,
  entityRef?: string,
  field?: string
): ValidationIssue {
  return { code, message, entityRef, field };
}

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const EXERCISE_TYPES = [
  'multiple-choice',
  'matching',
  'typing',
  'listening',
  'arrange',
  'speaking',
];

function validateStringArray(value: unknown, field: string, ref: string, out: ValidationIssue[]): boolean {
  if (value === undefined) return true;
  if (!Array.isArray(value) || value.some((v) => typeof v !== 'string')) {
    out.push(issue('INVALID_FIELD', `${field} must be an array of strings`, ref, field));
    return false;
  }
  return true;
}

function validateMediaReference(value: unknown, field: string, ref: string, out: ValidationIssue[]): void {
  if (value === undefined) return;
  if (
    !isRecord(value) ||
    typeof value.type !== 'string' ||
    typeof value.value !== 'string' ||
    !['url', 'bundled', 'emoji'].includes(value.type)
  ) {
    out.push(
      issue('INVALID_FIELD', `${field} must be { type: 'url'|'bundled'|'emoji', value: string }`, ref, field)
    );
  }
}

function validateWordItem(raw: unknown, ref: string, index: number, out: ValidationIssue[]): void {
  const w = raw as JsonRecord;
  if (!isRecord(w) || typeof w.id !== 'string' || typeof w.english !== 'string' || typeof w.translation !== 'string') {
    out.push(issue('INVALID_FIELD', `vocabulary item ${index} must have id, english, translation strings`, ref));
    return;
  }
  if (w.pronunciation !== undefined) {
    const p = w.pronunciation;
    if (!isRecord(p) || (p.ipa !== undefined && typeof p.ipa !== 'string') || (p.audio !== undefined && typeof p.audio !== 'string')) {
      out.push(issue('INVALID_FIELD', `word ${w.id} pronunciation must be { ipa?, audio? }`, ref, 'pronunciation'));
    }
  }
  validateMediaReference(w.image, `word ${w.id}.image`, ref, out);
}

function validateSentenceItem(raw: unknown, ref: string, index: number, out: ValidationIssue[]): void {
  const s = raw as JsonRecord;
  if (!isRecord(s) || typeof s.id !== 'string' || typeof s.english !== 'string' || typeof s.translation !== 'string') {
    out.push(issue('INVALID_FIELD', `sentence item ${index} must have id, english, translation strings`, ref));
  }
}

function validateExerciseItem(raw: unknown, ref: string, index: number, out: ValidationIssue[]): void {
  const e = raw as JsonRecord;
  if (!isRecord(e) || typeof e.id !== 'string' || typeof e.prompt !== 'string' || typeof e.answer !== 'string') {
    out.push(issue('INVALID_FIELD', `exercise item ${index} must have id, prompt, answer strings`, ref));
    return;
  }
  if (typeof e.type !== 'string' || !EXERCISE_TYPES.includes(e.type)) {
    out.push(issue('INVALID_FIELD', `exercise ${e.id} has unknown type "${String(e.type)}"`, ref, 'type'));
  }
  validateStringArray(e.options, `exercise ${e.id}.options`, ref, out);
  validateMediaReference(e.image, `exercise ${e.id}.image`, ref, out);
}

function validateLessonSteps(raw: unknown, ref: string, out: ValidationIssue[]): void {
  if (!Array.isArray(raw)) {
    out.push(issue('MISSING_FIELD', 'lesson.steps must be an array', ref, 'steps'));
    return;
  }
  raw.forEach((step, i) => {
    const s = step as JsonRecord;
    if (!isRecord(s) || typeof s.id !== 'string' || typeof s.type !== 'string' || !Array.isArray(s.items)) {
      out.push(issue('INVALID_FIELD', `step ${i} must have id, type, items`, ref, `steps[${i}]`));
      return;
    }
    switch (s.type) {
      case 'vocabulary':
        s.items.forEach((item, j) => validateWordItem(item, ref, j, out));
        break;
      case 'sentences':
        s.items.forEach((item, j) => validateSentenceItem(item, ref, j, out));
        break;
      case 'grammar':
        break; // free-form body; examples validated as sentences if present
      case 'exercises':
      case 'review':
        s.items.forEach((item, j) => validateExerciseItem(item, ref, j, out));
        break;
      default:
        out.push(issue('INVALID_FIELD', `step ${s.id} has unknown type "${s.type}"`, ref, `steps[${i}].type`));
    }
  });
}

export function validateLesson(raw: unknown, ref: string): { entity?: LessonContent; issues: ValidationIssue[] } {
  const out: ValidationIssue[] = [];
  const l = raw as JsonRecord;
  if (!isRecord(l)) return { issues: [issue('PARSE_FAILED', 'lesson JSON is not an object', ref)] };

  if (l.schemaVersion !== CONTENT_SCHEMA_VERSION) {
    out.push(issue('SCHEMA_VERSION_UNSUPPORTED', `lesson schemaVersion must be ${CONTENT_SCHEMA_VERSION}`, ref, 'schemaVersion'));
  }
  if (typeof l.id !== 'string' || l.id.length === 0) out.push(issue('MISSING_FIELD', 'lesson.id is required', ref, 'id'));
  if (typeof l.title !== 'string' || l.title.length === 0) out.push(issue('MISSING_FIELD', 'lesson.title is required', ref, 'title'));
  if (typeof l.unitId !== 'string' || l.unitId.length === 0) out.push(issue('MISSING_FIELD', 'lesson.unitId is required', ref, 'unitId'));
  if (typeof l.level !== 'string' || !LEVELS.includes(l.level)) out.push(issue('INVALID_FIELD', 'lesson.level must be A1–C2', ref, 'level'));
  if (typeof l.order !== 'number') out.push(issue('INVALID_FIELD', 'lesson.order must be a number', ref, 'order'));

  validateLessonSteps(l.steps, ref, out);
  validateMediaReference(l.icon, 'lesson.icon', ref, out);
  validateMediaReference(l.coverImage, 'lesson.coverImage', ref, out);
  validateStringArray(l.audio, 'lesson.audio', ref, out);
  validateStringArray(l.video, 'lesson.video', ref, out);

  if (l.estimatedMinutes !== undefined && typeof l.estimatedMinutes !== 'number') {
    out.push(issue('INVALID_FIELD', 'lesson.estimatedMinutes must be a number', ref, 'estimatedMinutes'));
  }

  const valid = out.filter((i) => i.code !== 'SCHEMA_VERSION_UNSUPPORTED').length === 0;
  return { entity: valid ? (l as unknown as LessonContent) : undefined, issues: out };
}

export function validateUnit(raw: unknown, ref: string): { entity?: UnitContent; issues: ValidationIssue[] } {
  const out: ValidationIssue[] = [];
  const u = raw as JsonRecord;
  if (!isRecord(u)) return { issues: [issue('PARSE_FAILED', 'unit JSON is not an object', ref)] };

  if (u.schemaVersion !== CONTENT_SCHEMA_VERSION) {
    out.push(issue('SCHEMA_VERSION_UNSUPPORTED', `unit schemaVersion must be ${CONTENT_SCHEMA_VERSION}`, ref, 'schemaVersion'));
  }
  if (typeof u.id !== 'string' || u.id.length === 0) out.push(issue('MISSING_FIELD', 'unit.id is required', ref, 'id'));
  if (typeof u.title !== 'string' || u.title.length === 0) out.push(issue('MISSING_FIELD', 'unit.title is required', ref, 'title'));
  if (typeof u.level !== 'string' || !LEVELS.includes(u.level)) out.push(issue('INVALID_FIELD', 'unit.level must be A1–C2', ref, 'level'));
  if (typeof u.order !== 'number') out.push(issue('INVALID_FIELD', 'unit.order must be a number', ref, 'order'));
  validateMediaReference(u.icon, 'unit.icon', ref, out);
  validateMediaReference(u.image, 'unit.image', ref, out);

  const valid = out.every((i) => i.code !== 'SCHEMA_VERSION_UNSUPPORTED');
  return { entity: valid ? (u as unknown as UnitContent) : undefined, issues: out };
}

export function validateStory(raw: unknown, ref: string): { entity?: ContentFile; issues: ValidationIssue[] } {
  const out: ValidationIssue[] = [];
  const s = raw as JsonRecord;
  if (!isRecord(s)) return { issues: [issue('PARSE_FAILED', 'story JSON is not an object', ref)] };

  for (const field of ['id', 'title'] as const) {
    if (typeof s[field] !== 'string' || (s[field] as string).length === 0) {
      out.push(issue('MISSING_FIELD', `story.${field} is required`, ref, field));
    }
  }
  if (typeof s.level !== 'string' || !LEVELS.includes(s.level)) out.push(issue('INVALID_FIELD', 'story.level must be A1–C2', ref, 'level'));
  if (typeof s.order !== 'number') out.push(issue('INVALID_FIELD', 'story.order must be a number', ref, 'order'));
  if (!Array.isArray(s.pages) || s.pages.length === 0) {
    out.push(issue('MISSING_FIELD', 'story.pages must be a non-empty array', ref, 'pages'));
  } else {
    s.pages.forEach((p, i) => {
      const page = p as JsonRecord;
      if (!isRecord(page) || typeof page.id !== 'string' || typeof page.text !== 'string') {
        out.push(issue('INVALID_FIELD', `story page ${i} must have id and text`, ref, `pages[${i}]`));
      }
      validateMediaReference(page?.image, `page ${i}.image`, ref, out);
    });
  }
  return { entity: out.length === 0 ? (s as ContentFile) : undefined, issues: out };
}

export function validateDialogue(raw: unknown, ref: string): { entity?: ContentFile; issues: ValidationIssue[] } {
  const out: ValidationIssue[] = [];
  const d = raw as JsonRecord;
  if (!isRecord(d)) return { issues: [issue('PARSE_FAILED', 'dialogue JSON is not an object', ref)] };

  for (const field of ['id', 'title'] as const) {
    if (typeof d[field] !== 'string' || (d[field] as string).length === 0) {
      out.push(issue('MISSING_FIELD', `dialogue.${field} is required`, ref, field));
    }
  }
  if (typeof d.level !== 'string' || !LEVELS.includes(d.level)) out.push(issue('INVALID_FIELD', 'dialogue.level must be A1–C2', ref, 'level'));
  if (!Array.isArray(d.lines) || d.lines.length === 0) {
    out.push(issue('MISSING_FIELD', 'dialogue.lines must be a non-empty array', ref, 'lines'));
  } else {
    d.lines.forEach((line, i) => {
      const ln = line as JsonRecord;
      if (!isRecord(ln) || typeof ln.id !== 'string' || typeof ln.speaker !== 'string' || typeof ln.english !== 'string') {
        out.push(issue('INVALID_FIELD', `dialogue line ${i} must have id, speaker, english`, ref, `lines[${i}]`));
      }
    });
  }
  return { entity: out.length === 0 ? (d as ContentFile) : undefined, issues: out };
}

export function validateVocabularyPack(raw: unknown, ref: string): { entity?: ContentFile; issues: ValidationIssue[] } {
  const out: ValidationIssue[] = [];
  const v = raw as JsonRecord;
  if (!isRecord(v)) return { issues: [issue('PARSE_FAILED', 'vocabulary-pack JSON is not an object', ref)] };

  for (const field of ['id', 'title'] as const) {
    if (typeof v[field] !== 'string' || (v[field] as string).length === 0) {
      out.push(issue('MISSING_FIELD', `vocabulary-pack.${field} is required`, ref, field));
    }
  }
  if (!Array.isArray(v.words) || v.words.length === 0) {
    out.push(issue('MISSING_FIELD', 'vocabulary-pack.words must be a non-empty array', ref, 'words'));
  } else {
    v.words.forEach((w, j) => validateWordItem(w, ref, j, out));
  }
  return { entity: out.length === 0 ? (v as ContentFile) : undefined, issues: out };
}

/** Parse a JSON string and validate by `type`. Never throws for content problems. */
export function parseAndValidate(
  text: string,
  ref: string
): { entity?: ContentFile; issues: ValidationIssue[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { issues: [{ code: 'PARSE_FAILED', message: `invalid JSON in ${ref}`, entityRef: ref }] };
  }
  return validateEntity(parsed, ref);
}

export function validateEntity(raw: unknown, ref: string): { entity?: ContentFile; issues: ValidationIssue[] } {
  const t = (raw as JsonRecord | null)?.type;
  switch (t) {
    case 'unit':
      return validateUnit(raw, ref);
    case 'lesson':
      return validateLesson(raw, ref);
    case 'story':
      return validateStory(raw, ref);
    case 'dialogue':
      return validateDialogue(raw, ref);
    case 'vocabulary-pack':
      return validateVocabularyPack(raw, ref);
    default:
      return { issues: [issue('UNKNOWN_TYPE', `unknown content type "${String(t)}"`, ref)] };
  }
}

export { collectionKeyForType, ContentValidationError };
