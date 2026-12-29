/** Structural validation for untrusted JSON content. */
import {
  CONTENT_SCHEMA_VERSION,
  collectionKeyForType,
  type ContentFile,
  type LessonContent,
  type UnitContent,
} from './types.ts';
import { ContentValidationError, type ValidationIssue } from './errors.ts';

type JsonRecord = Record<string, unknown>;
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function issue(code: ValidationIssue['code'], message: string, entityRef?: string, field?: string): ValidationIssue {
  return { code, message, entityRef, field };
}
function validOrder(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
function validateStringArray(value: unknown, field: string, ref: string, out: ValidationIssue[]): void {
  if (value !== undefined && (!Array.isArray(value) || value.some((v) => typeof v !== 'string'))) {
    out.push(issue('INVALID_FIELD', `${field} must be an array of strings`, ref, field));
  }
}
function validateMediaReference(value: unknown, field: string, ref: string, out: ValidationIssue[]): void {
  if (value === undefined) return;
  if (typeof value === 'string') {
    if (!value.trim()) out.push(issue('INVALID_FIELD', `${field} must not be an empty string`, ref, field));
    return;
  }
  if (!isRecord(value) || !['url', 'bundled', 'emoji'].includes(String(value.type)) ||
      typeof value.value !== 'string' || value.value.trim().length === 0) {
    out.push(issue('INVALID_FIELD', `${field} must be a media reference with type and non-empty value`, ref, field));
    return;
  }
  for (const key of ['mimeType', 'language', 'dialect', 'alt', 'poster'] as const) {
    if (value[key] !== undefined && typeof value[key] !== 'string') {
      out.push(issue('INVALID_FIELD', `${field}.${key} must be a string`, ref, `${field}.${key}`));
    }
  }
  if (value.durationMs !== undefined && (!validOrder(value.durationMs) || value.durationMs < 0)) {
    out.push(issue('INVALID_FIELD', `${field}.durationMs must be a non-negative number`, ref, `${field}.durationMs`));
  }
}
function validateMediaOrString(value: unknown, field: string, ref: string, out: ValidationIssue[]): void {
  if (typeof value === 'string') return;
  validateMediaReference(value, field, ref, out);
}
function validateMediaArray(value: unknown, field: string, ref: string, out: ValidationIssue[]): void {
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    out.push(issue('INVALID_FIELD', `${field} must be an array`, ref, field));
    return;
  }
  value.forEach((item, index) => {
    if (typeof item === 'string' && !item.trim()) out.push(issue('INVALID_FIELD', `${field}[${index}] must not be empty`, ref, `${field}[${index}]`));
    else validateMediaOrString(item, `${field}[${index}]`, ref, out);
  });
}
function validateWordItem(raw: unknown, ref: string, index: number, out: ValidationIssue[]): void {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.english !== 'string' || typeof raw.translation !== 'string') {
    out.push(issue('INVALID_FIELD', `vocabulary item ${index} must have id, english, translation strings`, ref));
    return;
  }
  if (raw.pronunciation !== undefined) {
    const pronunciation = raw.pronunciation;
    if (!isRecord(pronunciation)) out.push(issue('INVALID_FIELD', `word ${raw.id} pronunciation must be an object`, ref, 'pronunciation'));
    else validateMediaOrString(pronunciation.audio, `word ${raw.id}.pronunciation.audio`, ref, out);
  }
  validateMediaReference(raw.image, `word ${raw.id}.image`, ref, out);
}
function validateSentenceItem(raw: unknown, ref: string, index: number, out: ValidationIssue[]): void {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.english !== 'string' || typeof raw.translation !== 'string') {
    out.push(issue('INVALID_FIELD', `sentence item ${index} must have id, english, translation strings`, ref));
    return;
  }
  validateMediaOrString(raw.audio, `sentence ${raw.id}.audio`, ref, out);
}
function validateExerciseItem(raw: unknown, ref: string, index: number, out: ValidationIssue[]): void {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.prompt !== 'string' || typeof raw.answer !== 'string') {
    out.push(issue('INVALID_FIELD', `exercise item ${index} must have id, prompt, answer strings`, ref));
    return;
  }
  if (raw.type !== undefined && typeof raw.type !== 'string') {
    out.push(issue('INVALID_FIELD', `exercise ${raw.id}.type must be a string`, ref, 'type'));
  }
  validateStringArray(raw.options, `exercise ${raw.id}.options`, ref, out);
  validateMediaReference(raw.image, `exercise ${raw.id}.image`, ref, out);
  validateMediaOrString(raw.audio, `exercise ${raw.id}.audio`, ref, out);
  if (raw.correctIndex !== undefined && (!Number.isInteger(raw.correctIndex) || (raw.correctIndex as number) < 0)) {
    out.push(issue('INVALID_FIELD', `exercise ${raw.id}.correctIndex must be a non-negative integer`, ref, 'correctIndex'));
  }
}
function validateLessonSteps(raw: unknown, ref: string, out: ValidationIssue[]): void {
  if (!Array.isArray(raw)) {
    out.push(issue('MISSING_FIELD', 'lesson.steps must be an array', ref, 'steps'));
    return;
  }
  raw.forEach((step, index) => {
    if (!isRecord(step) || typeof step.id !== 'string' || typeof step.type !== 'string') {
      out.push(issue('INVALID_FIELD', `step ${index} must have string id and type`, ref, `steps[${index}]`));
      return;
    }
    if (step.items !== undefined && !Array.isArray(step.items)) {
      out.push(issue('INVALID_FIELD', `step ${step.id}.items must be an array`, ref, `steps[${index}].items`));
      return;
    }
    const itemBasedTypes = ['vocabulary', 'sentences', 'grammar', 'exercises', 'review'];
    if (itemBasedTypes.includes(step.type) && !Array.isArray(step.items)) {
      out.push(issue('MISSING_FIELD', `step ${step.id}.items is required for type ${step.type}`, ref, `steps[${index}].items`));
      return;
    }
    switch (step.type) {
      case 'vocabulary':
        (step.items as unknown[] ?? []).forEach((item, i) => validateWordItem(item, ref, i, out));
        break;
      case 'sentences':
        (step.items as unknown[] ?? []).forEach((item, i) => validateSentenceItem(item, ref, i, out));
        break;
      case 'grammar':
        (step.items as unknown[] ?? []).forEach((item, i) => {
          if (!isRecord(item) || typeof item.id !== 'string' || typeof item.title !== 'string' || typeof item.body !== 'string') {
            out.push(issue('INVALID_FIELD', `grammar item ${i} must have id, title and body`, ref, `steps[${index}].items[${i}]`));
          }
        });
        break;
      case 'exercises':
      case 'review':
        (step.items as unknown[] ?? []).forEach((item, i) => validateExerciseItem(item, ref, i, out));
        break;
      case 'video':
      case 'audio':
      case 'image':
        if (step.media === undefined) out.push(issue('MISSING_FIELD', `step ${step.id}.media is required`, ref, `steps[${index}].media`));
        else validateMediaReference(step.media, `step ${step.id}.media`, ref, out);
        break;
      default:
        // Preserve future step kinds. The renderer may add support independently;
        // ingestion must not destroy forward-compatible data.
        break;
    }
  });
}
function validateCommon(raw: JsonRecord, ref: string, out: ValidationIssue[]): void {
  if (raw.schemaVersion !== CONTENT_SCHEMA_VERSION) {
    out.push(issue('SCHEMA_VERSION_UNSUPPORTED', `schemaVersion must be ${CONTENT_SCHEMA_VERSION}`, ref, 'schemaVersion'));
  }
  if (typeof raw.id !== 'string' || !raw.id.trim()) out.push(issue('MISSING_FIELD', 'id is required', ref, 'id'));
  if (typeof raw.title !== 'string' || !raw.title.trim()) out.push(issue('MISSING_FIELD', 'title is required', ref, 'title'));
  if (typeof raw.level !== 'string' || !LEVELS.includes(raw.level)) out.push(issue('INVALID_FIELD', 'level must be A1–C2', ref, 'level'));
  if (!validOrder(raw.order)) out.push(issue('INVALID_FIELD', 'order must be a finite number', ref, 'order'));
}

export function validateLesson(raw: unknown, ref: string): { entity?: LessonContent; issues: ValidationIssue[] } {
  const out: ValidationIssue[] = [];
  if (!isRecord(raw)) return { issues: [issue('PARSE_FAILED', 'lesson JSON is not an object', ref)] };
  validateCommon(raw, ref, out);
  if (typeof raw.unitId !== 'string' || !raw.unitId.trim()) out.push(issue('MISSING_FIELD', 'lesson.unitId is required', ref, 'unitId'));
  if (isRecord(raw.metadata) && raw.metadata.unit !== undefined) {
    if (!isRecord(raw.metadata.unit) || typeof raw.metadata.unit.title !== 'string' || !raw.metadata.unit.title.trim()) {
      out.push(issue('INVALID_FIELD', 'lesson.metadata.unit must include a non-empty title', ref, 'metadata.unit'));
    }
  }
  validateLessonSteps(raw.steps, ref, out);
  validateMediaReference(raw.icon, 'lesson.icon', ref, out);
  validateMediaReference(raw.coverImage, 'lesson.coverImage', ref, out);
  validateMediaArray(raw.audio, 'lesson.audio', ref, out);
  validateMediaArray(raw.video, 'lesson.video', ref, out);
  if (raw.estimatedMinutes !== undefined && (!validOrder(raw.estimatedMinutes) || raw.estimatedMinutes < 0)) {
    out.push(issue('INVALID_FIELD', 'lesson.estimatedMinutes must be a non-negative number', ref, 'estimatedMinutes'));
  }
  return { entity: out.length === 0 ? raw as unknown as LessonContent : undefined, issues: out };
}
export function validateUnit(raw: unknown, ref: string): { entity?: UnitContent; issues: ValidationIssue[] } {
  const out: ValidationIssue[] = [];
  if (!isRecord(raw)) return { issues: [issue('PARSE_FAILED', 'unit JSON is not an object', ref)] };
  validateCommon(raw, ref, out);
  validateMediaReference(raw.icon, 'unit.icon', ref, out);
  validateMediaReference(raw.image, 'unit.image', ref, out);
  validateStringArray(raw.lessons, 'unit.lessons', ref, out);
  return { entity: out.length === 0 ? raw as unknown as UnitContent : undefined, issues: out };
}
export function validateStory(raw: unknown, ref: string): { entity?: ContentFile; issues: ValidationIssue[] } {
  const out: ValidationIssue[] = [];
  if (!isRecord(raw)) return { issues: [issue('PARSE_FAILED', 'story JSON is not an object', ref)] };
  validateCommon(raw, ref, out);
  if (!Array.isArray(raw.pages) || raw.pages.length === 0) {
    out.push(issue('MISSING_FIELD', 'story.pages must be a non-empty array', ref, 'pages'));
  } else raw.pages.forEach((page, index) => {
    if (!isRecord(page) || typeof page.id !== 'string' || typeof page.text !== 'string') {
      out.push(issue('INVALID_FIELD', `story page ${index} must have id and text`, ref, `pages[${index}]`));
      return;
    }
    validateMediaReference(page.image, `pages[${index}].image`, ref, out);
    validateMediaOrString(page.audio, `pages[${index}].audio`, ref, out);
    validateMediaReference(page.video, `pages[${index}].video`, ref, out);
  });
  if (raw.quiz !== undefined) {
    if (!Array.isArray(raw.quiz)) out.push(issue('INVALID_FIELD', 'story.quiz must be an array', ref, 'quiz'));
    else raw.quiz.forEach((item, index) => validateExerciseItem(item, ref, index, out));
  }
  validateMediaReference(raw.coverImage, 'story.coverImage', ref, out);
  return { entity: out.length === 0 ? raw as unknown as ContentFile : undefined, issues: out };
}
export function validateDialogue(raw: unknown, ref: string): { entity?: ContentFile; issues: ValidationIssue[] } {
  const out: ValidationIssue[] = [];
  if (!isRecord(raw)) return { issues: [issue('PARSE_FAILED', 'dialogue JSON is not an object', ref)] };
  validateCommon(raw, ref, out);
  if (!Array.isArray(raw.lines) || raw.lines.length === 0) {
    out.push(issue('MISSING_FIELD', 'dialogue.lines must be a non-empty array', ref, 'lines'));
  } else raw.lines.forEach((line, index) => {
    if (!isRecord(line) || typeof line.id !== 'string' || typeof line.speaker !== 'string' || typeof line.english !== 'string') {
      out.push(issue('INVALID_FIELD', `dialogue line ${index} must have id, speaker and english`, ref, `lines[${index}]`));
      return;
    }
    validateMediaOrString(line.audio, `lines[${index}].audio`, ref, out);
  });
  return { entity: out.length === 0 ? raw as unknown as ContentFile : undefined, issues: out };
}
export function validateVocabularyPack(raw: unknown, ref: string): { entity?: ContentFile; issues: ValidationIssue[] } {
  const out: ValidationIssue[] = [];
  if (!isRecord(raw)) return { issues: [issue('PARSE_FAILED', 'vocabulary-pack JSON is not an object', ref)] };
  validateCommon(raw, ref, out);
  // Empty words are valid for content packs whose metadata stores a different
  // assessment or activity payload (e.g. placement tests).
  if (!Array.isArray(raw.words)) out.push(issue('MISSING_FIELD', 'vocabulary-pack.words must be an array', ref, 'words'));
  else raw.words.forEach((word, index) => validateWordItem(word, ref, index, out));
  return { entity: out.length === 0 ? raw as unknown as ContentFile : undefined, issues: out };
}

export function parseAndValidate(text: string, ref: string): { entity?: ContentFile; issues: ValidationIssue[] } {
  let parsed: unknown;
  try { parsed = JSON.parse(text); }
  catch { return { issues: [issue('PARSE_FAILED', `invalid JSON in ${ref}`, ref)] }; }
  return validateEntity(parsed, ref);
}
export function validateEntity(raw: unknown, ref: string): { entity?: ContentFile; issues: ValidationIssue[] } {
  if (!isRecord(raw)) return { issues: [issue('PARSE_FAILED', 'content entity must be an object', ref)] };
  switch (raw.type) {
    case 'unit': return validateUnit(raw, ref);
    case 'lesson': return validateLesson(raw, ref);
    case 'story': return validateStory(raw, ref);
    case 'dialogue': return validateDialogue(raw, ref);
    case 'vocabulary-pack': return validateVocabularyPack(raw, ref);
    default: return { issues: [issue('UNKNOWN_TYPE', `unknown content type "${String(raw.type)}"`, ref)] };
  }
}
export { collectionKeyForType, ContentValidationError };
