import { useEffect, useState, type CSSProperties } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { loadTrustedEconomyBalance } from '@/services/supabase/dailyTasks';
import type { ContentRegistry } from '@/content/manifest/registry';
import type { LessonContent, WordItem } from '@/content/schemas/types';
import { audioService } from '@/services/audio/audioService';
import { getLearnerStorageKeys, readScopedValue } from '@/services/storage/learnerStorage';

interface GameState {
  coins: number;
  streak: number;
  last: string;
  today: number;
  goal: number;
  p: number;
  av: string;
  chest: string;
  wd: string;
  mute: boolean;
  ps: number;
  sl: boolean;
  stars: Record<string, number>;
}

interface LessonSource {
  t: string;
  a: string;
  w: string[];
  s: unknown[];
}

interface Props {
  registry: ContentRegistry;
  onNavigate: (route: 'lessons' | 'learning' | 'practice' | 'review' | 'rewards' | 'progress', params?: Record<string, string>) => void;
}

const DEFAULT_GAME: GameState = {
  coins: 20, streak: 0, last: '', today: 0, goal: 50, p: 0, av: '🙂',
  chest: '', wd: '', mute: false, ps: 0, sl: false, stars: {},
};

function readGameState(): GameState {
  try {
    const raw: unknown = JSON.parse(readScopedValue(localStorage, getLearnerStorageKeys().state, getLearnerStorageKeys().state.endsWith('.guest') ? 'he1' : undefined) ?? 'null');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return DEFAULT_GAME;
    const value = raw as Record<string, unknown>;
    const stars = value.stars && typeof value.stars === 'object' && !Array.isArray(value.stars)
      ? value.stars as Record<string, unknown> : {};
    return {
      coins: typeof value.coins === 'number' && Number.isFinite(value.coins) ? value.coins : DEFAULT_GAME.coins,
      streak: typeof value.streak === 'number' && Number.isFinite(value.streak) ? value.streak : 0,
      last: typeof value.last === 'string' ? value.last : '',
      today: typeof value.today === 'number' && Number.isFinite(value.today) ? value.today : 0,
      goal: [30, 50, 100].includes(Number(value.goal)) ? Number(value.goal) : 50,
      p: typeof value.p === 'number' && Number.isFinite(value.p) ? Math.max(0, value.p) : 0,
      av: typeof value.av === 'string' ? value.av : '🙂',
      chest: typeof value.chest === 'string' ? value.chest : '',
      wd: typeof value.wd === 'string' ? value.wd : '',
      mute: value.mute === true,
      ps: [0, 1, 2].includes(Number(value.ps)) ? Number(value.ps) : 0,
      sl: value.sl === true,
      stars: Object.fromEntries(Object.entries(stars).filter(([, score]) => typeof score === 'number' && Number.isFinite(score))) as Record<string, number>,
    };
  } catch {
    return DEFAULT_GAME;
  }
}

function saveGameState(next: GameState) {
  try {
    const raw: unknown = JSON.parse(readScopedValue(localStorage, getLearnerStorageKeys().state, getLearnerStorageKeys().state.endsWith('.guest') ? 'he1' : undefined) ?? 'null');
    const previous = raw && typeof raw === 'object' && !Array.isArray(raw)
      ? raw as Record<string, unknown> : {};
    localStorage.setItem(getLearnerStorageKeys().state, JSON.stringify({ ...previous, ...next }));
  } catch {
    // Current-session state remains available when storage is unavailable.
  }
}

function getLessonSource(lesson: LessonContent): LessonSource | null {
  const value = lesson.metadata?.sourceData;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  if (typeof source.t !== 'string' || typeof source.a !== 'string' || !Array.isArray(source.w) || !Array.isArray(source.s)) return null;
  return {
    t: source.t,
    a: source.a,
    w: source.w.filter((word): word is string => typeof word === 'string'),
    s: source.s,
  };
}

const UNIT_MASCOTS: Array<[string, string, string, string]> = [
  ['😄', '👋', 'wave', 'Hello!'], ['🧑‍✈️', '🗺️', 'look', 'Where are you from?'],
  ['🍔', '😋', 'bounce', 'Yummy!'], ['👨‍👩‍👧', '❤️', 'sway', 'This is my family.'],
  ['🎨', '🌈', 'hue', 'What color is it?'], ['🔢', '✨', 'jump', 'One, two, three!'],
  ['🧭', '📍', 'spin', 'Let us go!'], ['⏰', '😴', 'shake', 'Good morning!'],
  ['☀️', '☁️', 'float', 'It is sunny today.'], ['👩‍⚕️', '💊', 'nod', 'How do you feel?'],
  ['🛍️', '💳', 'hop', 'How much is it?'], ['✈️', '🌍', 'fly', 'Have a nice trip!'],
  ['🥰', '🎸', 'pulse', 'I love it!'],
];

export function V51LearnHome({ registry, onNavigate }: Props) {
  const [game, setGame] = useState<GameState>(() => readGameState());
  const [audioError, setAudioError] = useState('');
  const { user } = useAuth();
  const [economyReady, setEconomyReady] = useState(!user?.id);

  useEffect(() => {
    if (!user?.id) {
      setEconomyReady(true);
      return;
    }
    let active = true;
    setEconomyReady(false);
    setGame((previous) => ({ ...previous, coins: 0 }));
    void loadTrustedEconomyBalance(user.id).then((balance) => {
      if (!active) return;
      setGame((previous) => ({ ...previous, coins: balance.coins }));
      setEconomyReady(true);
    }).catch((error: unknown) => {
      if (!active) return;
      console.error('Could not load the trusted learner economy balance:', error);
      setAudioError('تعذّر تحميل رصيد العملات من الخادم. أعد المحاولة لاحقًا.');
      setEconomyReady(true);
    });
    return () => { active = false; };
  }, [user?.id]);
  const today = new Date().toDateString();
  const todayXp = game.last === today ? game.today : 0;
  const goal = game.goal || 50;
  const goalPercent = Math.min(100, Math.max(0, todayXp * 100 / goal));

  const sourceLessons = registry.lessons
    .filter((lesson) => lesson.metadata?.sourceSection === 'L')
    .sort((a, b) => {
      const ai = typeof a.metadata?.sourceIndex === 'number' ? a.metadata.sourceIndex : a.order;
      const bi = typeof b.metadata?.sourceIndex === 'number' ? b.metadata.sourceIndex : b.order;
      return ai - bi;
    })
    .map((lesson) => ({ lesson, source: getLessonSource(lesson) }))
    .filter((item): item is { lesson: LessonContent; source: LessonSource } => item.source !== null);

  const dictionary = registry.vocabulary.find((pack) => pack.id === 'v51-course-dictionary');
  const dailyWords = dictionary?.type === 'vocabulary-pack'
    ? [...dictionary.words].sort((a, b) => {
        const ao = typeof a.metadata?.sourceOrder === 'number' ? a.metadata.sourceOrder : Number.MAX_SAFE_INTEGER;
        const bo = typeof b.metadata?.sourceOrder === 'number' ? b.metadata.sourceOrder : Number.MAX_SAFE_INTEGER;
        return ao - bo;
      })
    : [];
  const dailyWord: WordItem | undefined = dailyWords.length
    ? dailyWords[Math.floor(Date.now() / 86400000) % dailyWords.length]
    : undefined;

  async function playDailyWord() {
    if (!dailyWord) return;
    setAudioError('');
    try {
      await audioService.play({ text: dailyWord.english, options: { language: 'en-US', dialect: 'US', rate: game.sl ? 0.65 : [0.65, 0.8, 0.9][game.ps] } });
      // Guest rewards remain local. Authenticated balances are ledger-backed and
      // must never be minted by a browser-only state update.
      if (!user?.id && game.wd !== today) {
        const next = { ...game, wd: today, coins: game.coins + 2 };
        setGame(next);
        saveGameState(next);
      }
    } catch {
      setAudioError('تعذّر تشغيل النطق على هذا الجهاز.');
    }
  }

  const firstUnitId = registry.units[0]?.unit.id;
  const totalPathNodes = sourceLessons.length * 3;
  const completedPathNodes = Math.min(totalPathNodes, Math.max(0, Math.floor(game.p)));

  return (
    <div className="v51-learn-home" dir="rtl">
      <div className="v51-learn-top">
        <button type="button" className="v51-pill" onClick={() => onNavigate('rewards')} aria-label="المتجر والعملات">🪙 {economyReady ? game.coins : '…'}</button>
        <span className="v51-pill" aria-label="سلسلة المواظبة">🔥 {game.streak}</span>
        <button type="button" className="v51-pill" onClick={() => firstUnitId && onNavigate('lessons', { unitId: firstUnitId })} aria-label="المقرر">📘 {registry.units.length}</button>
      </div>

      <section className="v51-greeting-card" aria-label="ملخص هدف اليوم">
        <div className="v51-goal-ring" style={{ '--goal-percent': goalPercent } as CSSProperties}>
          <span>{game.av}</span>
        </div>
        <div className="v51-greeting-copy">
          <b>مرحبًا {readName()}! 👋</b>
          <small>هدف اليوم: {todayXp}/{goal} XP</small>
        </div>
        <button type="button" className={`v51-chest-button ${game.chest !== today ? 'ready' : ''}`} onClick={() => onNavigate('rewards')} aria-label="صندوق اليوم">🎁</button>
      </section>

      <div className="v51-course-progress" aria-label="تقدم مسار التعلم">
        <span>تقدمك في المسار</span>
        <b>{completedPathNodes}/{totalPathNodes} خطوة</b>
      </div>
      <div className="v51-course-progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={totalPathNodes} aria-valuenow={completedPathNodes} aria-label="تقدم مسار التعلم">
        <i style={{ width: `${totalPathNodes ? completedPathNodes / totalPathNodes * 100 : 0}%` }} />
      </div>

      {dailyWord && (
        <button type="button" className="v51-daily-word" onClick={() => void playDailyWord()} aria-label={`استمع إلى كلمة اليوم ${dailyWord.english}`}>
          <span className="v51-daily-emoji">{dailyWord.emoji ?? '⭐'}</span>
          <span className="v51-daily-copy">
            <small>⭐ كلمة اليوم {game.wd === today ? '✅' : user?.id ? '· اضغط للاستماع' : '· اضغط لتكسب 2 🪙'}</small>
            <b dir="ltr">{dailyWord.english}</b>
            {dailyWord.pronunciation?.ipa && <em dir="ltr">{dailyWord.pronunciation.ipa}</em>}
          </span>
          <span className="v51-daily-translation">{dailyWord.translation}</span>
          <span className="v51-audio-mark" aria-hidden="true">🔊</span>
        </button>
      )}
      {audioError && <p className="v51-audio-error" role="status">{audioError}</p>}

      {sourceLessons.map(({ lesson, source }, index) => {
        const firstNode = index * 3;
        const lockedSection = firstNode > completedPathNodes;
        const mascot = UNIT_MASCOTS[index % UNIT_MASCOTS.length];
        return (
          <section key={lesson.id} className="v51-unit-section">
            <div className="v51-unit-banner" style={{ opacity: lockedSection ? .6 : 1 }}>
              {lockedSection ? '🔒' : '✅'} الوحدة {index + 1} · {source.a}
            </div>
            <div className="v51-unit-path">
              <button type="button" className={`v51-c3 ${index % 2 ? 'l' : 'r'} ${mascot[2]}`}
                aria-label={mascot[3]} onClick={() => { void audioService.play({ text: mascot[3], options: { language: 'en-US', dialect: 'US' } }).catch(() => setAudioError('تعذّر تشغيل النطق على هذا الجهاز.')); }}>
                <span className="v51-c3b" style={{ '--v51-c3-animation': `v51-c3-${mascot[2]}` } as CSSProperties}>
                  {[1, 2, 3, 4, 5].map((layer) => <i key={layer} style={{ transform: `translateZ(-${layer * 2}px)`, filter: `brightness(${1 - layer * .1})` }}>{mascot[0]}</i>)}
                  <b>{mascot[0]}</b>
                </span>
                <span className="v51-c3sh" />
                <span className="v51-c3a">{mascot[1]}</span>
              </button>
              {([
                { emoji: '🎓', mode: 'learn' as const, route: 'learning' as const },
                { emoji: '🏋️', mode: 'practice' as const, route: 'practice' as const },
                { emoji: '🔀', mode: 'review' as const, route: 'review' as const },
              ]).map((node, nodeIndex) => {
                const nodeIndexGlobal = firstNode + nodeIndex;
                const done = nodeIndexGlobal < completedPathNodes;
                const current = nodeIndexGlobal === completedPathNodes;
                const stars = game.stars[String(nodeIndexGlobal)] ?? 0;
                const canOpen = done || current;
                return (
                  <button key={node.mode} type="button" disabled={!canOpen}
                    className={`v51-path-node v51-node-n${(nodeIndex + index) % 4} ${done ? 'done' : current ? 'current' : 'locked'}`}
                    aria-label={`${source.a}: ${node.mode === 'learn' ? 'تعلّم' : node.mode === 'practice' ? 'تدرّب' : 'مراجعة'}`}
                    onClick={() => {
                      if (!canOpen) return;
                      if (node.mode === 'learn') onNavigate('learning', { lessonId: lesson.id, sourceNodeIndex: String(nodeIndexGlobal) });
                      else onNavigate(node.route, { lessonId: lesson.id, sourceMode: node.mode });
                    }}>
                    {done ? <>✓{stars > 0 && <small>{'⭐'.repeat(stars)}</small>}</> : current ? nodeIndexGlobal % 3 === 0 ? '⏩' : node.emoji : '🔒'}
                    {current && nodeIndexGlobal % 3 === 0 && <span className="v51-skip-tip">التخطّي إلى هنا؟</span>}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
      <button type="button" className="v51-floating-gift" onClick={() => onNavigate('rewards')} aria-label="الهدية اليومية">🎁</button>
    </div>
  );
}

function readName(): string {
  try {
    const raw: unknown = JSON.parse(readScopedValue(localStorage, getLearnerStorageKeys().state, getLearnerStorageKeys().state.endsWith('.guest') ? 'he1' : undefined) ?? 'null');
    if (raw && typeof raw === 'object' && !Array.isArray(raw) && typeof (raw as Record<string, unknown>).name === 'string') {
      return (raw as Record<string, unknown>).name as string;
    }
  } catch {
    // Use the neutral greeting if profile storage is unavailable.
  }
  return '';
}
