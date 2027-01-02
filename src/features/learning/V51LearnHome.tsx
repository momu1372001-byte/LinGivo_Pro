import { useEffect, useState, type CSSProperties } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { loadTrustedEconomyBalance } from '@/services/supabase/dailyTasks';
import type { ContentRegistry } from '@/content/manifest/registry';
import type { LessonContent, WordItem } from '@/content/schemas/types';
import { audioService } from '@/services/audio/audioService';
import { getLearnerStorageKeys, readScopedValue } from '@/services/storage/learnerStorage';
import { V51Owl } from '@/app/V51Chrome';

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
      <header className="v51-learn-status" aria-label="ملخص الرصيد والتقدم">
        <button type="button" className="v51-learn-stat v51-learn-coins" onClick={() => onNavigate('rewards')} aria-label={`رصيد العملات: ${game.coins}`}>
          <span className="v51-learn-coin-icon" aria-hidden="true">◈</span><b>{economyReady ? game.coins : '…'}</b>
        </button>
        <span className="v51-learn-stat v51-learn-streak" aria-label={`سلسلة المواظبة: ${game.streak}`}><span aria-hidden="true">♨</span><b>{game.streak}</b></span>
        <button type="button" className="v51-learn-crown" onClick={() => onNavigate('progress')} aria-label="الإنجازات">♛</button>
        <button type="button" className="v51-learn-level" onClick={() => firstUnitId && onNavigate('lessons', { unitId: firstUnitId })} aria-label={`المقرر، ${registry.units.length} وحدات`}>{Math.max(1, Math.floor(completedPathNodes / 3) + 1)}</button>
      </header>
      <section className="v51-learn-hero" aria-label="ملخص التعلم اليومي">
        <div className="v51-learn-mascot-wrap"><V51Owl mood="wave" /><span className="v51-learn-mascot-status" aria-hidden="true" /></div>
        <button type="button" className="v51-learn-daily-card" onClick={() => void playDailyWord()} aria-label={dailyWord ? `استمع إلى كلمة اليوم ${dailyWord.english}` : 'كلمة اليوم'}>
          <small>⭐ كلمة اليوم · {user?.id ? 'استمع الآن' : game.wd === today ? 'تم الاستماع' : '+2 🪙'}</small>
          <b dir="ltr">{dailyWord?.english ?? 'Hello'}</b><span>{dailyWord?.translation ?? 'مرحبًا'}</span><i aria-hidden="true">🔊</i>
        </button>
        <button type="button" className={`v51-learn-chest ${game.chest !== today ? 'ready' : ''}`} onClick={() => onNavigate('rewards')} aria-label="صندوق المكافأة اليومية">
          <span aria-hidden="true">🎁</span><b>{todayXp}/{goal}</b><small>XP اليوم</small>
        </button>
      </section>
      {audioError && <p className="v51-learn-audio-error" role="status">{audioError}</p>}
      <div className="v51-learn-map-summary"><span>رحلتك التعليمية</span><b>{completedPathNodes}/{totalPathNodes} خطوة</b></div>
      <div className="v51-learn-map-progress" role="progressbar" aria-valuemin={0} aria-valuemax={totalPathNodes} aria-valuenow={completedPathNodes} aria-label="تقدم مسار التعلم">
        <i style={{ width: `${totalPathNodes ? completedPathNodes / totalPathNodes * 100 : 0}%` }} />
      </div>
      <main className="v51-learn-map" aria-label="مسار الوحدات والدروس">
        {sourceLessons.map(({ lesson, source }, index) => {
          const firstNode = index * 3;
          const lockedSection = firstNode > completedPathNodes;
          return (
            <section key={lesson.id} className="v51-learn-unit">
              <div className={`v51-learn-unit-banner ${lockedSection ? 'locked' : ''}`}>
                <span className="v51-learn-unit-badge">★</span><b>أساسي {index + 1}: {source.a}</b><span className="v51-learn-unit-number">{index + 1}</span>
              </div>
              <div className="v51-learn-path">
                <svg className="v51-learn-path-line" viewBox="0 0 360 440" preserveAspectRatio="none" aria-hidden="true"><path d="M180 4 C180 72 286 74 286 146 S74 218 74 292 S180 364 180 436" /></svg>
                {([
                  { emoji: '👋', mode: 'learn' as const, route: 'learning' as const, title: source.w[0] ?? lesson.title },
                  { emoji: '🏙️', mode: 'practice' as const, route: 'practice' as const, title: source.w[1] ?? 'Practice' },
                  { emoji: '🔀', mode: 'review' as const, route: 'review' as const, title: source.w[2] ?? 'Review' },
                ]).map((node, nodeIndex) => {
                  const nodeIndexGlobal = firstNode + nodeIndex;
                  const done = nodeIndexGlobal < completedPathNodes;
                  const current = nodeIndexGlobal === completedPathNodes;
                  const stars = game.stars[String(nodeIndexGlobal)] ?? 0;
                  const canOpen = done || current;
                  return (
                    <div key={node.mode} className={`v51-learn-node-slot slot-${nodeIndex}`}>
                      <button type="button" disabled={!canOpen} className={`v51-learn-node ${done ? 'done' : current ? 'current' : 'locked'}`}
                        aria-label={`${source.a}: ${node.mode === 'learn' ? 'تعلّم' : node.mode === 'practice' ? 'تدرّب' : 'مراجعة'}`}
                        onClick={() => {
                          if (!canOpen) return;
                          if (node.mode === 'learn') onNavigate('learning', { lessonId: lesson.id, sourceNodeIndex: String(nodeIndexGlobal) });
                          else onNavigate(node.route, { lessonId: lesson.id, sourceMode: node.mode });
                        }}>
                        <span>{done ? '✓' : current ? node.emoji : '🔒'}</span>
                        {done && stars > 0 && <small>{'★'.repeat(stars)}</small>}
                        {current && <i aria-hidden="true" />}
                      </button>
                      <div className="v51-learn-node-label"><b>{node.title}</b><span>{node.mode === 'learn' ? 'تعلّم' : node.mode === 'practice' ? 'تدرّب' : 'مراجعة'}</span></div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </main>
      <button type="button" className="v51-learn-floating-star" onClick={() => onNavigate('progress')} aria-label="عرض الإنجازات">✦</button>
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
