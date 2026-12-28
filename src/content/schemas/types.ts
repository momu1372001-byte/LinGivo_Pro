/** JSON contracts for the data-driven Lingivo content engine. */
export const CONTENT_SCHEMA_VERSION = 1 as const;
export type ContentLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type MediaReference = string | {
  type: 'url' | 'bundled' | 'emoji';
  value: string;
  mimeType?: string;
  language?: string;
  dialect?: string;
  durationMs?: number;
  alt?: string;
  poster?: string;
};

export interface ContentMetadata {
  [key: string]: unknown;
}

export interface MediaAsset {
  id: string;
  kind: 'image' | 'audio' | 'video' | 'attachment';
  reference: MediaReference;
  description?: string;
  mimeType?: string;
  language?: string;
  dialect?: string;
  durationMs?: number;
  order?: number;
}

export interface WordItem {
  id: string;
  english: string;
  translation: string;
  pronunciation?: { ipa?: string; audio?: string | MediaReference; };
  image?: MediaReference;
  emoji?: string;
  metadata?: ContentMetadata;
}

export interface SentenceItem {
  id: string;
  english: string;
  translation: string;
  audio?: string | MediaReference;
  metadata?: ContentMetadata;
}

export interface GrammarExplanation {
  id: string;
  title: string;
  body: string;
  examples?: SentenceItem[];
  metadata?: ContentMetadata;
}

export type ExerciseType =
  | 'multiple-choice' | 'matching' | 'typing' | 'listening' | 'arrange' | 'speaking'
  | 'fill-blank' | 'true-false' | 'translation' | 'ordering' | 'reading' | 'custom';

export interface ExerciseItem {
  id: string;
  type: ExerciseType | (string & {});
  prompt: string;
  answer: string;
  options?: string[];
  correctIndex?: number;
  audio?: string | MediaReference;
  image?: MediaReference;
  hint?: string;
  explanation?: string;
  metadata?: ContentMetadata;
}

/** Known structured steps plus a forward-compatible extension shape. */
export type LessonStep =
  | { id: string; type: 'vocabulary'; items: WordItem[]; title?: string; metadata?: ContentMetadata }
  | { id: string; type: 'sentences'; items: SentenceItem[]; title?: string; metadata?: ContentMetadata }
  | { id: string; type: 'grammar'; items: GrammarExplanation[]; title?: string; metadata?: ContentMetadata }
  | { id: string; type: 'exercises' | 'review'; items: ExerciseItem[]; title?: string; metadata?: ContentMetadata }
  | {
      id: string;
      type: 'video' | 'audio' | 'image';
      title?: string;
      media: MediaReference;
      items?: unknown[];
      metadata?: ContentMetadata;
    }
  | {
      id: string;
      type: string;
      title?: string;
      items?: unknown[];
      media?: MediaReference;
      metadata?: ContentMetadata;
      [key: string]: unknown;
    };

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
  audio?: Array<string | MediaReference>;
  video?: Array<string | MediaReference>;
  attachments?: MediaAsset[];
  settings?: ContentMetadata;
  metadata?: ContentMetadata;
  [key: string]: unknown;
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
  lessons?: string[];
  metadata?: ContentMetadata;
  [key: string]: unknown;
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
    audio?: string | MediaReference;
    video?: MediaReference;
    metadata?: ContentMetadata;
  }>;
  quiz?: ExerciseItem[];
  metadata?: ContentMetadata;
  [key: string]: unknown;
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
    audio?: string | MediaReference;
    metadata?: ContentMetadata;
  }>;
  metadata?: ContentMetadata;
  [key: string]: unknown;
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
  [key: string]: unknown;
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
