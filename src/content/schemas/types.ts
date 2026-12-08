/**
 * Content type system for Lingivo's JSON-driven content engine.
 *
 * All educational content is data, never embedded in components. Every
 * entity carries a stable unique id, an order, and a metadata bag for
 * future extensions without schema breakage.
 */

export const CONTENT_SCHEMA_VERSION = 1 as const;

export type ContentLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type MediaReference =
  | { type: 'url'; value: string }
  | { type: 'bundled'; value: string }
  | { type: 'emoji'; value: string };

export interface ContentMetadata {
  [key: string]: unknown;
}

export interface MediaAsset {
  id: string;
  kind: 'image' | 'audio' | 'video' | 'attachment';
  reference: MediaReference;
  description?: string;
}

export interface WordItem {
  id: string;
  english: string;
  translation: string;
  pronunciation?: {
    ipa?: string;
    audio?: string;
  };
  image?: MediaReference;
  emoji?: string;
  metadata?: ContentMetadata;
}

export interface SentenceItem {
  id: string;
  english: string;
  translation: string;
  audio?: string;
  metadata?: ContentMetadata;
}

export interface GrammarExplanation {
  id: string;
  title: string;
  body: string;
  examples?: SentenceItem[];
}

export type ExerciseType =
  | 'multiple-choice'
  | 'matching'
  | 'typing'
  | 'listening'
  | 'arrange'
  | 'speaking';

export interface ExerciseItem {
  id: string;
  type: ExerciseType;
  prompt: string;
  answer: string;
  options?: string[];
  audio?: string;
  image?: MediaReference;
  hint?: string;
  metadata?: ContentMetadata;
}

export type LessonStep =
  | { id: string; type: 'vocabulary'; items: WordItem[] }
  | { id: string; type: 'sentences'; items: SentenceItem[] }
  | { id: string; type: 'grammar'; items: GrammarExplanation[] }
  | { id: string; type: 'exercises'; items: ExerciseItem[] }
  | { id: string; type: 'review'; items: ExerciseItem[] };

export interface LessonContent {
  schemaVersion: number;
  type: 'lesson';
  id: string;
  title: string;
  description?: string;
  unitId: string;
  level: ContentLevel;
  order: number;
  icon?: MediaReference;
  coverImage?: MediaReference;
  estimatedMinutes?: number;
  steps: LessonStep[];
  audio?: string[];
  video?: string[];
  attachments?: MediaAsset[];
  settings?: ContentMetadata;
  metadata?: ContentMetadata;
}

export interface UnitContent {
  schemaVersion: number;
  type: 'unit';
  id: string;
  title: string;
  description?: string;
  level: ContentLevel;
  order: number;
  icon?: MediaReference;
  image?: MediaReference;
  /** Lessons registered via manifest files. Order inside the unit is by lesson `order`. */
  metadata?: ContentMetadata;
}

export interface StoryContent {
  schemaVersion: number;
  type: 'story';
  id: string;
  title: string;
  level: ContentLevel;
  order: number;
  coverImage?: MediaReference;
  premium?: boolean;
  pages: Array<{
    id: string;
    text: string;
    translation?: string;
    image?: MediaReference;
    audio?: string;
  }>;
  quiz?: ExerciseItem[];
  metadata?: ContentMetadata;
}

export interface DialogueContent {
  schemaVersion: number;
  type: 'dialogue';
  id: string;
  title: string;
  level: ContentLevel;
  order: number;
  lines: Array<{
    id: string;
    speaker: string;
    english: string;
    translation?: string;
    audio?: string;
  }>;
  metadata?: ContentMetadata;
}

export interface VocabularyPackContent {
  schemaVersion: number;
  type: 'vocabulary-pack';
  id: string;
  title: string;
  level: ContentLevel;
  order: number;
  words: WordItem[];
  metadata?: ContentMetadata;
}

export type ContentFile = UnitContent | LessonContent | StoryContent | DialogueContent | VocabularyPackContent;

export type ContentCollectionKey = 'units' | 'lessons' | 'stories' | 'dialogues' | 'vocabulary';

export const collectionKeyForType: Record<ContentFile['type'], ContentCollectionKey> = {
  unit: 'units',
  lesson: 'lessons',
  story: 'stories',
  dialogue: 'dialogues',
  'vocabulary-pack': 'vocabulary',
};
