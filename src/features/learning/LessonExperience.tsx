import { useEffect, useMemo, useState } from 'react';
import type { ExerciseItem, LessonContent, SentenceItem, WordItem } from '@/content/schemas/types';
import { AudioActionButton } from '@/components/audio/AudioActionButton';
import { speechService } from '@/services/speech/speechService';
import { V51Owl } from '@/app/V51Chrome';
import type { UnitNode } from '@/content/manifest/registry';
import {
  calculateLessonScore,
  collectLessonExercises,
  getLessonStepLabel,
  isExerciseCorrect,
} from './lessonEngine';

interface LessonBrowserProps {
  unit: UnitNode;
  completedLessonIds: Set<string>;
  onSelectLesson: (lessonId: string) => void;
  onBack: () => void;
}

export function LessonBrowser({ unit, completedLessonIds, onSelectLesson, onBack }: LessonBrowserProps) {
  const completedCount = unit.lessons.filter((lesson) => completedLessonIds.has(lesson.id)).length;
  return (
    <section className="space-y-5" dir="rtl">
      <button type="button" onClick={onBack} className="text-sm font-semibold text-indigo-700">← العودة إلى الوحدات</button>
      <header className="rounded-2xl border border-slate-200 bg-white p-5">
        <p className="text-sm text-slate-500">{unit.unit.level}</p>
        <h2 className="mt-1 text-xl font-bold">{unit.unit.title}</h2>
        <p className="mt-2 text-sm text-slate-500">{completedCount} من {unit.lessons.length} دروس مكتملة</p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${unit.lessons.length ? completedCount / unit.lessons.length * 100 : 0}%` }} />
        </div>
      </header>
      <div className="space-y-3">
        {unit.lessons.map((lesson, index) => {
          const completed = completedLessonIds.has(lesson.id);
          return (
            <button
              key={lesson.id}
              type="button"
              onClick={() => onSelectLesson(lesson.id)}
              className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-right transition hover:border-indigo-300 hover:bg-indigo-50"
            >
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold ${completed ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                {completed ? '✓' : index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-slate-900">{lesson.title}</span>
                {lesson.description && <span className="mt-1 block text-sm text-slate-500">{lesson.description}</span>}
              </span>
              <span className="text-slate-400">‹</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function createLessonOperationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `lesson-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
}

interface LessonPlayerProps {
  lesson: LessonContent;
  sourceLessons: LessonContent[];
  dictionary: ReadonlyMap<string, WordItem>;
  onBack: () => void;
  onComplete: (lessonId: string, percentage: number, answers: Record<string, string>, durationSeconds: number, operationId: string) => Promise<void> | void;
  draftKey: string;
}

function resolveWord(word: WordItem, dictionary: ReadonlyMap<string, WordItem>): WordItem {
  const sourceKey = typeof word.metadata?.sourceKey === 'string' ? word.metadata.sourceKey : '';
  const sourceWord = sourceKey ? dictionary.get(sourceKey) : undefined;
  return {
    ...word,
    translation: word.translation || sourceWord?.translation || '',
    emoji: word.emoji || sourceWord?.emoji,
    pronunciation: word.pronunciation?.ipa ? word.pronunciation : sourceWord?.pronunciation ?? word.pronunciation,
  };
}

function stableShuffle<T>(items: T[], seed: string): T[] {
  const result = [...items];
  let state = Array.from(seed).reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 2166136261);
  for (let index = result.length - 1; index > 0; index -= 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const target = state % (index + 1);
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

function buildReferencePracticeExercises(
  lesson: LessonContent,
  sourceLessons: LessonContent[],
  dictionary: ReadonlyMap<string, WordItem>,
): ExerciseItem[] {
  const wordStep = lesson.steps.find((step) => step.type === 'vocabulary');
  const sentenceStep = lesson.steps.find((step) => step.type === 'sentences');
  const words = wordStep && Array.isArray(wordStep.items)
    ? (wordStep.items as WordItem[]).map((word) => resolveWord(word, dictionary)).filter((word) => word.english && word.translation)
    : [];
  const sentences = sentenceStep && Array.isArray(sentenceStep.items)
    ? sentenceStep.items as SentenceItem[]
    : [];
  const allSentences = sourceLessons.flatMap((item) => {
    const step = item.steps.find((candidate) => candidate.type === 'sentences');
    return step && Array.isArray(step.items) ? step.items as SentenceItem[] : [];
  });
  const englishPool = allSentences.map((item) => item.english).filter(Boolean);
  const translationPool = allSentences.map((item) => item.translation).filter(Boolean);
  const tasks: ExerciseItem[] = [];
  const optionsFor = (answer: string, pool: string[], seed: string) => stableShuffle(
    [answer, ...pool.filter((value) => value && value !== answer)], seed,
  ).filter((value, index, all) => all.indexOf(value) === index).slice(0, 4);

  words.slice(0, 2).forEach((word, index) => {
    tasks.push({
      id: `${lesson.id}-reference-translation-${index + 1}`,
      type: 'multiple-choice',
      prompt: word.translation,
      answer: word.english,
      options: optionsFor(word.english, words.map((item) => item.english), `${lesson.id}-word-${index}`),
      metadata: { sourceKind: 'v51-word-translation' },
    });
  });
  const visualWords = words.filter((word) => word.emoji).slice(0, 4);
  if (visualWords.length >= 3) {
    const visualAnswer = visualWords[0];
    const visualOptions = stableShuffle(visualWords, `${lesson.id}-visual-choice`);
    tasks.push({
      id: `${lesson.id}-reference-image-choice`,
      type: 'multiple-choice',
      prompt: 'اختر الصورة الصحيحة',
      answer: visualAnswer.english,
      options: visualOptions.map((word) => word.english),
      metadata: {
        sourceKind: 'v51-image-choice',
        visualOptions: visualOptions.map((word) => ({ value: word.english, emoji: word.emoji })),
      },
    });
  }

  const sentenceModes = ['arrange', 'ec', 'sc', 'fill-blank', 'ordering', 'listening'] as const;
  const passes = Math.max(1, Math.min(6, 2, Math.ceil(7 / Math.max(1, sentences.length))));
  for (let pass = 0; pass < passes; pass += 1) {
    sentences.forEach((sentence, sentenceIndex) => {
      const mode = sentenceModes[(sentenceIndex * 2 + pass) % sentenceModes.length];
      const id = `${lesson.id}-reference-${mode}-${pass + 1}-${sentenceIndex + 1}`;
      const tokens = Array.isArray(sentence.metadata?.sourceWordTokens)
        ? (sentence.metadata?.sourceWordTokens as unknown[]).filter((token): token is string => typeof token === 'string')
        : sentence.english.replace(/[,.!?]/g, '').split(/\s+/);
      const distractors = Array.isArray(sentence.metadata?.sourceDistractors)
        ? (sentence.metadata?.sourceDistractors as unknown[]).filter((token): token is string => typeof token === 'string')
        : [];
      if (mode === 'arrange' || mode === 'ordering') {
        tasks.push({
          id, type: mode, prompt: sentence.translation, answer: tokens.join(' '),
          options: stableShuffle([...tokens, ...distractors], id),
          metadata: { sourceKind: 'v51-sentence-order' },
        });
      } else if (mode === 'ec') {
        tasks.push({
          id, type: 'multiple-choice', prompt: sentence.translation, answer: sentence.english,
          options: optionsFor(sentence.english, englishPool, id),
          metadata: { sourceKind: 'v51-arabic-to-english' },
        });
      } else if (mode === 'sc') {
        tasks.push({
          id, type: 'multiple-choice', prompt: sentence.english, answer: sentence.translation,
          options: optionsFor(sentence.translation, translationPool, id),
          metadata: { sourceKind: 'v51-english-to-arabic' },
        });
      } else if (mode === 'fill-blank') {
        const missingIndex = Math.min(2, Math.max(0, tokens.length - 1));
        const answer = tokens[missingIndex] ?? '';
        const prompt = tokens.map((token, index) => index === missingIndex ? '_____' : token).join(' ');
        tasks.push({
          id, type: 'fill-blank', prompt, answer,
          options: optionsFor(answer, [...distractors, ...tokens], id),
          metadata: { sourceKind: 'v51-cloze', passageTranslation: sentence.translation },
        });
      } else {
        tasks.push({
          id, type: 'listening', prompt: 'اختر الجملة التي تسمعها', answer: sentence.translation,
          options: optionsFor(sentence.translation, translationPool, id),
          metadata: { sourceKind: 'v51-listening', audioText: sentence.english },
        });
      }
    });
  }

  const pairs = words.slice(0, 3).map((word) => ({ left: word.english, right: word.translation }));
  if (pairs.length > 1) {
    tasks.push({
      id: `${lesson.id}-reference-matching`,
      type: 'matching',
      prompt: 'وصّل كل كلمة بمعناها الصحيح',
      answer: pairs.map((pair) => `${pair.left}=${pair.right}`).join(';'),
      metadata: { sourceKind: 'v51-word-matching', pairs },
    });
  }
  return tasks;
}

function ExercisePanel({
  exercise,
  index,
  total,
  response,
  checked,
  onResponse,
  onCheck,
  onContinue,
  isLast,
}: {
  exercise: ExerciseItem;
  index: number;
  total: number;
  response: string;
  checked: boolean;
  onResponse: (value: string) => void;
  onCheck: () => void;
  onContinue: () => void;
  isLast: boolean;
}) {
  const correct = checked && isExerciseCorrect(exercise, response);
  const metadata = exercise.metadata as Record<string, unknown> | undefined;
  const passage = typeof metadata?.passage === 'string' ? metadata.passage : '';
  const passageTranslation = typeof metadata?.passageTranslation === 'string' ? metadata.passageTranslation : '';
  const rawPairs = Array.isArray(metadata?.pairs) ? metadata.pairs : [];
  const matchingPairs = rawPairs.flatMap((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
    const pair = item as Record<string, unknown>;
    return typeof pair.left === 'string' && typeof pair.right === 'string'
      ? [{ left: pair.left, right: pair.right }] : [];
  });
  const isMatching = exercise.type === 'matching' && matchingPairs.length > 0;
  const visualOptions = Array.isArray(metadata?.visualOptions)
    ? metadata.visualOptions.flatMap((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
      const option = item as Record<string, unknown>;
      return typeof option.value === 'string' && typeof option.emoji === 'string'
        ? [{ value: option.value, emoji: option.emoji }] : [];
    })
    : [];
  const [selectedMatchLeft, setSelectedMatchLeft] = useState('');
  const [matchedPairs, setMatchedPairs] = useState<Record<string, string>>({});
  const [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const speechCapabilities = speechService.getCapabilities();
  const usesChoices = Array.isArray(exercise.options) && exercise.options.length > 0 && !isMatching;
  const exerciseLabels: Record<string, string> = {
    'multiple-choice': 'اختر الإجابة', matching: 'التوصيل', typing: 'اكتب الإجابة', listening: 'استمع واختر',
    arrange: 'رتّب الكلمات', speaking: 'تدرّب على النطق', 'fill-blank': 'أكمل الفراغ',
    'true-false': 'صح أم خطأ', translation: 'الترجمة', ordering: 'ترتيب الكلمات', reading: 'فهم المقروء', custom: 'نشاط',
  };
  const answerNeedsText = !isMatching && (!usesChoices || exercise.type === 'typing' || exercise.type === 'translation' || exercise.type === 'speaking');
  const audioReference = exercise.audio ?? (typeof metadata?.audio === 'string' ? metadata.audio : undefined);
  const isWordOrder = exercise.type === 'arrange' || exercise.type === 'ordering';
  const wordTokens = usesChoices && isWordOrder ? exercise.options ?? [] : [];
  const allPairsMatched = isMatching && matchingPairs.every((pair) => Boolean(matchedPairs[pair.left]));
  useEffect(() => () => speechService.stopRecognition(), []);

  async function recognizeSpeech() {
    setSpeechError('');
    try {
      const permitted = await speechService.requestPermission();
      if (!permitted) throw new Error('إذن الميكروفون غير متاح. تحقق من إعدادات الجهاز.');
      setListening(true);
      const transcript = await speechService.startRecognition({ language: 'en-US', continuous: false, interimResults: false });
      if (transcript.trim()) onResponse(transcript.trim());
    } catch (cause) {
      setSpeechError(cause instanceof Error ? cause.message : 'تعذّر التعرف على الكلام.');
    } finally {
      setListening(false);
    }
  }

  function chooseMatchRight(right: string) {
    if (!selectedMatchLeft || Object.values(matchedPairs).includes(right)) return;
    const next = { ...matchedPairs, [selectedMatchLeft]: right };
    setMatchedPairs(next);
    onResponse(matchingPairs.map((pair) => `${pair.left}=${next[pair.left] ?? ''}`).join(';'));
    setSelectedMatchLeft('');
  }

  return (
    <div className="space-y-5" dir="rtl">
      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>السؤال {index + 1} من {total}</span>
        <span>{exerciseLabels[exercise.type] ?? 'نشاط الدرس'}</span>
      </div>
      {passage && (
        <article className="rounded-2xl bg-indigo-50 p-4">
          <p dir="ltr" className="text-left leading-7 text-slate-800">{passage}</p>
          {passageTranslation && <p className="mt-3 border-t border-indigo-100 pt-3 text-sm leading-7 text-slate-600">{passageTranslation}</p>}
        </article>
      )}
      <div className="v51-lesson-mascot"><V51Owl mood={checked ? (correct ? 'happy' : 'sad') : 'wave'} /></div>
      <h3 className="text-xl font-bold leading-relaxed text-slate-900">{exercise.prompt}</h3>
      <div className="v51-lesson-audio">
        <AudioActionButton text={typeof metadata?.audioText === 'string' ? metadata.audioText : exercise.prompt} audio={audioReference} options={{ language: 'en-US', dialect: 'US' }} />
      </div>
      {isMatching && (
        <div className="v51-match-board grid grid-cols-2 gap-3" aria-label="وصّل كل عبارة بترجمتها">
          <div className="space-y-2">
            <p className="text-center text-sm font-bold">العبارة</p>
            {matchingPairs.map((pair) => (
              <button key={pair.left} type="button" disabled={checked || Boolean(matchedPairs[pair.left])}
                aria-pressed={selectedMatchLeft === pair.left}
                onClick={() => setSelectedMatchLeft(pair.left)}
                className={`v51-match-tile ${selectedMatchLeft === pair.left ? 'selected' : ''} ${matchedPairs[pair.left] ? 'matched' : ''}`}>
                {pair.left}{matchedPairs[pair.left] ? ' ✓' : ''}
              </button>
            ))}
          </div>
          <div className="space-y-2">
            <p className="text-center text-sm font-bold">المعنى</p>
            {[...matchingPairs].reverse().map((pair) => {
              const used = Object.values(matchedPairs).includes(pair.right);
              return <button key={pair.right} type="button" disabled={checked || used || !selectedMatchLeft}
                onClick={() => chooseMatchRight(pair.right)} className={`v51-match-tile ${used ? 'matched' : ''}`}>{pair.right}{used ? ' ✓' : ''}</button>;
            })}
          </div>
          <button type="button" className="col-span-2 text-sm font-bold text-rose-200" disabled={checked || !Object.keys(matchedPairs).length}
            onClick={() => { setMatchedPairs({}); setSelectedMatchLeft(''); onResponse(''); }}>إعادة التوصيل</button>
        </div>
      )}
      {usesChoices && (
        <div className="grid gap-2">
          {exercise.options?.map((option, optionIndex) => {
            const selected = response === option;
            const isAnswer = checked && isExerciseCorrect(exercise, option);
            return (
              <div key={`${exercise.id}-option-${optionIndex}`} className="v51-exercise-choice-row">
                <button
                  type="button"
                  disabled={checked}
                  onClick={() => onResponse(option)}
                  className={`v51-exercise-choice ${isAnswer ? 'correct' : selected ? 'selected' : ''} ${checked && !isAnswer && selected ? 'wrong' : ''}`}
                >
                  {visualOptions.length ? <><span className="v51-image-choice-emoji" aria-hidden="true">{visualOptions.find((item) => item.value === option)?.emoji ?? '⭐'}</span><span className="sr-only">{option}</span></> : option}
                </button>
                <AudioActionButton
                  text={option}
                  options={{ language: /[\u0600-\u06FF]/.test(option) ? 'ar-EG' : 'en-US', dialect: /[\u0600-\u06FF]/.test(option) ? 'EG' : 'US' }}
                  label=" "
                  className="v51-exercise-choice-audio"
                />
              </div>
            );
          })}
        </div>
      )}
      {isWordOrder && wordTokens.length > 0 && (
        <div className="space-y-3 rounded-xl bg-white/95 p-3 text-slate-900">
          <p className="text-sm font-semibold">اضغط الكلمات بالترتيب الصحيح:</p>
          <div className="min-h-12 rounded-lg border border-dashed border-violet-300 bg-violet-50 p-2 text-left" dir="ltr">{response || 'Your sentence…'}</div>
          <div className="flex flex-wrap gap-2" dir="ltr">
            {wordTokens.map((token, tokenIndex) => {
              const selectedCount = response.trim().split(/\\s+/).filter((part) => part === token).length;
              const availableCount = wordTokens.filter((candidate) => candidate === token).length;
              const usedUp = selectedCount >= availableCount;
              return (
                <button
                  key={tokenIndex}
                  type="button"
                  disabled={checked || usedUp}
                  aria-pressed={usedUp}
                  onClick={() => onResponse(response ? response + ' ' + token : token)}
                  className="rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm font-semibold text-violet-900 disabled:cursor-not-allowed disabled:opacity-40"
                >{token}</button>
              );
            })}
          </div>
          <button type="button" disabled={checked || !response} onClick={() => onResponse('')} className="text-sm font-semibold text-rose-700">مسح الترتيب</button>
        </div>
      )}
      {exercise.type === 'speaking' && (
        <div className="v51-speech-control space-y-2">
          <button type="button" disabled={checked || listening || speechCapabilities.recognition === 'unavailable'}
            onClick={() => void recognizeSpeech()} className="v51-speech-button">
            {listening ? '🎙️ جارٍ الاستماع…' : '🎙️ اضغط وتحدث بالإنجليزية'}
          </button>
          {speechCapabilities.recognition === 'unavailable' && <p className="text-xs text-amber-100">التعرف على الكلام غير مدعوم هنا؛ يمكنك كتابة ما نطقت به في الحقل أدناه.</p>}
          {speechError && <p role="alert" className="text-xs text-rose-100">{speechError}</p>}
        </div>
      )}
      {answerNeedsText && !isWordOrder && (
        <label className="block space-y-2 text-sm font-medium text-slate-600">
          {exercise.type === 'speaking' ? 'اكتب ما نطقت به للتحقق من الإجابة' : exercise.type === 'translation' ? 'اكتب الترجمة' : 'اكتب إجابتك'}
          <input
            value={response}
            disabled={checked}
            onChange={(event) => onResponse(event.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white p-3 text-left text-base text-slate-900 outline-none focus:border-indigo-500"
            dir="auto"
            placeholder={exercise.type === "speaking" ? "اكتب الجملة التي نطقتها" : "Type your answer"}
          />
        </label>
      )}
      {checked && (
        <div className={`rounded-xl p-4 ${correct ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
          <p className="font-bold">{correct ? 'إجابة صحيحة! أحسنت' : 'ليست الإجابة الصحيحة'}</p>
          {!correct && <p className="mt-1 text-sm">الإجابة الصحيحة: <strong dir="auto">{exercise.answer}</strong></p>}
          {!correct && exercise.hint && <p className="mt-2 text-sm">{exercise.hint}</p>}
        </div>
      )}
      {exercise.explanation && checked && <p className="rounded-xl bg-white/90 p-3 text-sm text-slate-700">{exercise.explanation}</p>}
      {!checked ? (
        <button type="button" disabled={!response.trim() || (isMatching && !allPairsMatched)} onClick={onCheck} className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-300">
          تحقق من الإجابة
        </button>
      ) : (
        <button type="button" onClick={onContinue} className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white">
          {isLast ? 'إنهاء التدريبات' : 'السؤال التالي'}
        </button>
      )}
    </div>
  );
}

function SpeechCheckButton({ target }: { target: string }) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState('');
  const capabilities = speechService.getCapabilities();
  useEffect(() => () => speechService.stopRecognition(), []);
  async function start() {
    setTranscript('');
    setError('');
    try {
      const permitted = await speechService.requestPermission();
      if (!permitted) throw new Error('إذن الميكروفون غير متاح.');
      setListening(true);
      const result = await speechService.startRecognition({ language: 'en-US', continuous: false, interimResults: false });
      setTranscript(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تعذّر التعرف على الكلام.');
    } finally {
      setListening(false);
    }
  }
  return (
    <div className="v51-word-microphone">
      <button type="button" disabled={listening || capabilities.recognition === 'unavailable'} onClick={() => void start()}>
        {listening ? '🎙️ جارٍ الاستماع…' : '🎙️'}
      </button>
      {transcript && <span dir="ltr" className={transcript.trim().toLocaleLowerCase() === target.trim().toLocaleLowerCase() ? 'correct' : ''}>{transcript}</span>}
      {error && <span role="alert">{error}</span>}
    </div>
  );
}

export function LessonPlayer({ lesson, sourceLessons, dictionary, onBack, onComplete, draftKey }: LessonPlayerProps) {
  const generatedExercises = useMemo(
    () => buildReferencePracticeExercises(lesson, sourceLessons, dictionary),
    [lesson, sourceLessons, dictionary],
  );
  const [draft] = useState(() => {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(draftKey) ?? 'null');
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
      const value = raw as Record<string, unknown>;
      const stepIndex = Number.isInteger(value.stepIndex) && Number(value.stepIndex) >= 0 && Number(value.stepIndex) < lesson.steps.length ? Number(value.stepIndex) : 0;
      const step = lesson.steps[stepIndex];
      const baseCount = step && Array.isArray(step.items) ? step.items.length : 0;
      const exerciseCount = step && (step.type === 'exercises' || step.type === 'review') ? baseCount + generatedExercises.length : baseCount;
      const exerciseIndex = Number.isInteger(value.exerciseIndex) && Number(value.exerciseIndex) >= 0 && Number(value.exerciseIndex) < Math.max(1, exerciseCount) ? Number(value.exerciseIndex) : 0;
      return {
        stepIndex,
        exerciseIndex,
        response: typeof value.response === 'string' ? value.response : '',
        checked: value.checked === true,
        responses: value.responses && typeof value.responses === 'object' && !Array.isArray(value.responses)
          ? Object.fromEntries(Object.entries(value.responses).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
          : {},
        startedAt: typeof value.startedAt === 'number' && Number.isFinite(value.startedAt) ? value.startedAt : Date.now(),
        operationId: typeof value.operationId === 'string' && /^[a-zA-Z0-9-]{8,100}$/.test(value.operationId) ? value.operationId : createLessonOperationId(),
      };
    } catch { return null; }
  });
  const [stepIndex, setStepIndex] = useState(draft?.stepIndex ?? 0);
  const [exerciseIndex, setExerciseIndex] = useState(draft?.exerciseIndex ?? 0);
  const [response, setResponse] = useState(draft?.response ?? '');
  const [checked, setChecked] = useState(draft?.checked ?? false);
  const [responses, setResponses] = useState<Record<string, string>>(draft?.responses ?? {});
  const [finished, setFinished] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [startedAt] = useState(() => draft?.startedAt ?? Date.now());
  const [operationId] = useState(() => draft?.operationId ?? createLessonOperationId());
  const exercises = useMemo(() => collectLessonExercises(lesson), [lesson]);
  const step = lesson.steps[stepIndex];
  const stepExercises = step && (step.type === 'exercises' || step.type === 'review')
    ? [...generatedExercises, ...(step.items as ExerciseItem[])]
    : [];
  const currentExercise = stepExercises[exerciseIndex];
  const rawCurrentWord = step?.type === 'vocabulary' ? (step.items as WordItem[])[exerciseIndex] : undefined;
  const currentWord = rawCurrentWord ? resolveWord(rawCurrentWord, dictionary) : undefined;
  const currentSentence = step?.type === 'sentences' ? (step.items as SentenceItem[])[exerciseIndex] : undefined;
  const activityCounts = lesson.steps.map((item) => {
    if (item.type === 'exercises' || item.type === 'review') return (item.items as ExerciseItem[]).length + generatedExercises.length;
    if ((item.type === 'vocabulary' || item.type === 'sentences') && Array.isArray(item.items)) return item.items.length;
    return 1;
  });
  const totalActivities = activityCounts.reduce((sum, count) => sum + count, 0);
  const completedBefore = activityCounts.slice(0, stepIndex).reduce((sum, count) => sum + count, 0);
  const completedActivities = Math.min(totalActivities, completedBefore + Math.min(exerciseIndex + 1, activityCounts[stepIndex] ?? 1));
  const progress = totalActivities ? Math.round(completedActivities / totalActivities * 100) : 0;
  const activityTitle = step?.type === 'vocabulary' ? 'كلمة جديدة'
    : step?.type === 'sentences' ? 'جملة جديدة'
      : currentExercise?.type === 'listening' ? 'اختر ما تسمعه'
        : currentExercise?.type === 'matching' ? 'اختر الزوجين المناسبين'
          : currentExercise?.type === 'arrange' || currentExercise?.type === 'ordering' ? 'رتّب الجملة'
            : currentExercise?.type === 'fill-blank' ? 'أكمل الجملة'
              : currentExercise?.type === 'speaking' ? 'تدرّب على النطق'
                : currentExercise?.type === 'reading' ? 'فهم المقروء'
                  : 'اختر الإجابة الصحيحة';

  useEffect(() => {
    if (finished) return;
    try {
      localStorage.setItem(draftKey, JSON.stringify({ stepIndex, exerciseIndex, response, checked, responses, startedAt, operationId }));
    } catch { /* The current lesson remains usable when durable browser storage is unavailable. */ }
  }, [draftKey, stepIndex, exerciseIndex, response, checked, responses, startedAt, operationId, finished]);

  const updateResponse = (value: string) => {
    setResponse(value);
    if (currentExercise) setResponses((previous) => ({ ...previous, [currentExercise.id]: value }));
  };

  const completeLesson = async () => {
    if (submitting) return;
    const trustedAnswers = Object.fromEntries(exercises.map((exercise) => [exercise.id, responses[exercise.id] ?? '']));
    const score = calculateLessonScore(exercises, trustedAnswers);
    setSubmitting(true);
    setSubmitError('');
    try {
      await onComplete(lesson.id, score.percentage, trustedAnswers, Math.max(0, Math.round((Date.now() - startedAt) / 1000)), operationId);
      try { localStorage.removeItem(draftKey); } catch { /* Completion is already confirmed by the completion handler. */ }
      setFinished(true);
    } catch (error) {
      console.error('Lesson completion could not be verified or saved:', error);
      setSubmitError('تعذر التحقق من نتيجة الدرس أو حفظها. تحقق من الاتصال ثم أعد المحاولة؛ لن تفقد إجاباتك.');
    } finally {
      setSubmitting(false);
    }
  };

  const advance = () => {
    if (stepIndex < lesson.steps.length - 1) {
      setStepIndex((value) => value + 1);
      setExerciseIndex(0);
      setResponse('');
      setChecked(false);
      return;
    }
    void completeLesson();
  };

  const advanceItem = () => {
    const itemCount = step && Array.isArray(step.items) ? step.items.length : 0;
    if (exerciseIndex < itemCount - 1) {
      setExerciseIndex((value) => value + 1);
      setResponse('');
      setChecked(false);
    } else {
      advance();
    }
  };

  const continueExercise = () => {
    if (exerciseIndex < stepExercises.length - 1) {
      setExerciseIndex((value) => value + 1);
      setResponse('');
      setChecked(false);
    } else {
      advance();
    }
  };

  if (finished) {
    const score = calculateLessonScore(exercises, responses);
    const stars = score.percentage >= 100 ? 3 : score.percentage >= 80 ? 2 : 1;
    return (
      <section className="v51-lesson-player v51-lesson-result space-y-5 text-center" dir="rtl">
        <div className="v51-result-rays" aria-hidden="true" />
        <V51Owl mood="happy" />
        <h2 className="text-3xl font-black">{score.percentage >= 100 ? 'عمل رائع!' : score.percentage >= 80 ? 'أحسنت!' : 'واصل التقدم!'}</h2>
        <p className="text-sm">{score.percentage >= 80 ? 'إجاباتك ممتازة، واصل بهذا المستوى!' : 'التدريب يصنع الإتقان، أعد المحاولة لتحسين دقتك.'}</p>
        <div className="v51-result-stars" aria-label={`${stars} نجوم`}>{[1, 2, 3].map((star) => <span key={star}>{star <= stars ? '★' : '☆'}</span>)}</div>
        <div className="v51-result-stats">
          <div><small>الدقة</small><b>🎯 {score.percentage}%</b></div>
          <div><small>الإجابات الصحيحة</small><b>{score.correct}/{score.total}</b></div>
          <div><small>الوقت</small><b>⏱️ {Math.max(0, Math.round((Date.now() - startedAt) / 1000))}ث</b></div>
        </div>
        <button type="button" onClick={onBack} className="v51-result-continue">متابعة</button>
      </section>
    );
  }

  if (!step) return <p className="p-6 text-rose-700">تعذر تحميل خطوات هذا الدرس.</p>;

  return (
    <section className="v51-lesson-player" dir="rtl">
      {draft && <p role="status" className="v51-lesson-resume">تم استعادة تقدمك السابق؛ يمكنك المتابعة من حيث توقفت.</p>}
      <div className="v51-lesson-topbar">
        <span className="v51-lesson-hints" aria-label="التلميحات المتاحة">💡</span>
        <div className="v51-lesson-top-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="تقدم الدرس">
          <i style={{ width: `${progress}%` }} />
        </div>
        <button type="button" onClick={onBack} aria-label="الخروج من الدرس والعودة" className="v51-lesson-exit">✕</button>
      </div>
      <div className="v51-lesson-activity-row">
        <span>{activityTitle}</span>
        <b>{completedActivities} من {totalActivities}</b>
      </div>
      {submitError && <div role="alert" className="v51-lesson-submit-error">{submitError}<button type="button" disabled={submitting} onClick={() => void completeLesson()}>{submitting ? 'جارٍ التحقق والحفظ…' : 'إعادة المحاولة'}</button></div>}
      {submitting && <p role="status" className="text-center text-sm text-violet-100">جارٍ التحقق من الإجابات وحفظ المحاولة…</p>}
      <div className="v51-lesson-stage">
        {step.type === 'vocabulary' && currentWord && (
          <div className="v51-lesson-word-screen">
            <div className="v51-lesson-word-card">
              <div className="v51-lesson-word-english" dir="ltr">
                <span>{currentWord.english}</span>
                <small>ــــــــــــــــ</small>
              </div>
              <V51Owl mood="wave" />
            </div>
            <p className="v51-lesson-word-translation">{currentWord.translation}</p>
            {currentWord.pronunciation?.ipa && <p className="v51-lesson-word-ipa" dir="ltr">{currentWord.pronunciation.ipa}</p>}
            <div className="v51-lesson-word-controls">
              <button type="button" className="v51-lesson-people" aria-label="المساعدة">👥</button>
              <AudioActionButton text={currentWord.english} audio={currentWord.pronunciation?.audio} options={{ language: 'en-US', dialect: 'US' }} className="v51-lesson-speaker" />
              <SpeechCheckButton target={currentWord.english} />
            </div>
            <button type="button" className="v51-lesson-primary" onClick={advanceItem}>متابعة</button>
          </div>
        )}
        {step.type === 'sentences' && currentSentence && (
          <div className="v51-lesson-word-screen">
            <div className="v51-lesson-word-card sentence">
              <div className="v51-lesson-word-english" dir="ltr"><span>{currentSentence.english}</span><small>ــــــــــــــــ</small></div>
              <V51Owl mood="wave" />
            </div>
            <p className="v51-lesson-word-translation">{currentSentence.translation}</p>
            <div className="v51-lesson-word-controls">
              <button type="button" className="v51-lesson-people" aria-label="المساعدة">●</button>
              <AudioActionButton text={currentSentence.english} audio={currentSentence.audio} options={{ language: 'en-US', dialect: 'US' }} className="v51-lesson-speaker" />
              <SpeechCheckButton target={currentSentence.english} />
            </div>
            <button type="button" className="v51-lesson-primary" onClick={advanceItem}>متابعة</button>
          </div>
        )}
        {(step.type === 'exercises' || step.type === 'review') && currentExercise && (
          <ExercisePanel
            exercise={currentExercise}
            index={exerciseIndex}
            total={stepExercises.length}
            response={response}
            checked={checked}
            onResponse={updateResponse}
            onCheck={() => setChecked(true)}
            onContinue={continueExercise}
            isLast={exerciseIndex === stepExercises.length - 1}
          />
        )}
        {step.type === 'grammar' && (
          <div className="space-y-4">
            {(step.items as Array<{ id: string; title: string; body: string; examples?: Array<{ english: string; translation: string }> }>).map((item) => (
              <article key={item.id} className="space-y-2">
                <h2 className="text-xl font-bold">{item.title}</h2>
                <p className="leading-7 text-slate-700">{item.body}</p>
                {item.examples?.map((example, index) => <p key={index} className="rounded-lg bg-slate-50 p-3"><span dir="ltr" className="block text-left">{example.english}</span><span className="mt-1 block text-sm text-slate-500">{example.translation}</span></p>)}
              </article>
            ))}
            <button type="button" className="v51-lesson-primary" onClick={advance}>متابعة</button>
          </div>
        )}
        {!['vocabulary', 'sentences', 'exercises', 'review', 'grammar'].includes(step.type) && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold">{step.title ?? getLessonStepLabel(step)}</h2>
            <p className="text-sm leading-7 text-slate-100">هذا النوع من الأنشطة محفوظ في بيانات المصدر، وسيتم توصيل عارضه عند إضافة دعمه.</p>
            <button type="button" className="v51-lesson-primary" onClick={advance}>متابعة</button>
          </div>
        )}
        {(step.type === 'exercises' || step.type === 'review') && !currentExercise && (
          <button type="button" className="v51-lesson-primary" onClick={advance}>متابعة</button>
        )}
      </div>
    </section>
  );
}