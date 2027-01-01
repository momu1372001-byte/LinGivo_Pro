import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { syncVocabularyFavorites, setVocabularyFavorite } from '@/services/supabase/vocabularyFavorites';
import type {
  DialogueContent,
  ExerciseItem,
  LessonContent,
  StoryContent,
  VocabularyPackContent,
  WordItem,
} from '@/content/schemas/types';
import type { ContentRegistry } from '@/content/manifest/registry';
import { AudioActionButton } from '@/components/audio/AudioActionButton';
import { audioService } from '@/services/audio/audioService';
import { speechService } from '@/services/speech/speechService';
import { SpeechPracticePanel } from '@/features/speaking/SpeechPracticePanel';
import { calculateLessonScore, isExerciseCorrect } from '@/features/learning/lessonEngine';
import { getLearnerStorageKeys, readScopedValue } from '@/services/storage/learnerStorage';
import { applyVocabularyReview, loadVocabularyReviewStates, recordVocabularyReviewActivity, type V51ReviewGrade, type VocabularyReviewState } from '@/services/supabase/vocabularyReviewData';
import { loadLearnerContentSnapshot, retryLearnerContentFavorites, setLearnerContentFavorite, syncLearnerContentProgress } from '@/services/supabase/learnerContentSync';
import { claimV51DailyTask, claimV51MysteryChest, loadTrustedEconomyBalance, type V51DailyTaskId, type V51DailyTaskResult, type V51MysteryChestResult } from '@/services/supabase/dailyTasks';
import { loadTrustedAchievements } from '@/services/supabase/achievements';
import { completeV51Content, hasV51DialogueRewardClaim } from '@/services/supabase/contentCompletion';
import { endMeasuredLearningSession, heartbeatMeasuredLearningSession, recordMeasuredLearningEvent, startMeasuredLearningSession } from '@/services/supabase/learningSessions';
import { recordRoleplayHint, recordRoleplayTurnEvidence } from '@/services/supabase/roleplayEvidence';

type FeatureRoute =
  | 'vocabulary' | 'stories' | 'dialogues' | 'speaking' | 'listening'
  | 'pronunciation' | 'review' | 'practice' | 'progress' | 'achievements'
  | 'rewards' | 'profile' | 'settings' | 'premium';

interface FeatureWorkspaceProps {
  route: FeatureRoute;
  params: Record<string, string>;
  registry: ContentRegistry;
  lessonProgress: Record<string, { percentage: number; completedAt: string }>;
  onNavigate: (route: 'home' | 'lessons' | 'learning' | FeatureRoute, params?: Record<string, string>) => void;
}

const FAVORITES_KEY = () => getLearnerStorageKeys().favorites;
const SETTINGS_KEY = () => getLearnerStorageKeys().preferences;
const PROFILE_KEY = () => getLearnerStorageKeys().profile;

function readJson<T>(key: string, fallback: T): T {
  try {
    const keys = getLearnerStorageKeys();
    const legacyKey = key === keys.profile ? 'lingivo.user-profile.v1' : key === keys.preferences ? 'lingivo.user-settings.v1' : undefined;
    const raw = readScopedValue(localStorage, key, key.endsWith('.guest') ? legacyKey : undefined);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function PageHeading({ eyebrow, title, description, onBack }: {
  eyebrow: string; title: string; description?: string; onBack: () => void;
}) {
  return (
    <header className="space-y-3" dir="rtl">
      <button type="button" onClick={onBack} className="text-sm font-semibold text-indigo-700 hover:text-indigo-900">← الرئيسية</button>
      <div>
        <p className="text-xs font-bold tracking-wide text-indigo-600">{eyebrow}</p>
        <h2 className="mt-1 text-2xl font-black text-slate-900">{title}</h2>
        {description && <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>}
      </div>
    </header>
  );
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center" dir="rtl">
    <div className="text-3xl">📚</div>
    <h3 className="mt-3 font-bold text-slate-800">{title}</h3>
    <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
  </div>;
}

function VocabularyView({ packs, favoritesOnly = false }: { packs: VocabularyPackContent[]; favoritesOnly?: boolean }) {
  const [query, setQuery] = useState('');
  const { user } = useAuth();
  const userId = user?.id;
  const [favorites, setFavorites] = useState<string[]>(() => {
    try { return JSON.parse(readScopedValue(localStorage, FAVORITES_KEY(), getLearnerStorageKeys().state.endsWith('.guest') ? 'lingivo.vocabulary-favorites.v1' : undefined) ?? '[]') as string[]; }
    catch { return []; }
  });
  const [favoritesReady, setFavoritesReady] = useState(!userId);

  useEffect(() => {
    const storageKey = getLearnerStorageKeys(userId).favorites;
    let localIds: string[] = [];
    try {
      const legacyKey = userId ? undefined : 'lingivo.vocabulary-favorites.v1';
      const raw: unknown = JSON.parse(readScopedValue(localStorage, storageKey, legacyKey) ?? '[]');
      if (Array.isArray(raw)) localIds = raw.filter((item): item is string => typeof item === 'string');
    } catch { /* A malformed local favorite list must not block remote recovery. */ }
    setFavorites(localIds);
    if (!userId) { setFavoritesReady(true); return; }
    let active = true;
    setFavoritesReady(false);
    void syncVocabularyFavorites(userId, localIds).then((merged) => {
      if (!active) return;
      setFavorites(merged);
      try { localStorage.setItem(FAVORITES_KEY(), JSON.stringify(merged)); } catch { /* Keep the in-memory favorites. */ }
      setFavoritesReady(true);
    }).catch((error: unknown) => {
      if (!active) return;
      console.error('Could not synchronize vocabulary favorites:', error);
      setFavoritesReady(true);
    });
    return () => { active = false; };
  }, [userId]);

  const words = useMemo(() => packs.flatMap((pack) => pack.words.map((word) => ({ ...word, packTitle: pack.title, packLevel: pack.level }))), [packs]);
  const visible = words.filter((word) => {
    const matches = !query || word.english.toLocaleLowerCase().includes(query.toLocaleLowerCase()) || word.translation.includes(query);
    return matches && (!favoritesOnly || favorites.includes(word.id));
  });
  function toggleFavorite(id: string) {
    const isFavorite = !favorites.includes(id);
    const next = isFavorite ? [...favorites, id] : favorites.filter((item) => item !== id);
    setFavorites(next);
    try { localStorage.setItem(FAVORITES_KEY(), JSON.stringify(next)); } catch { /* session state remains usable */ }
    if (userId) {
      void setVocabularyFavorite(userId, id, isFavorite).catch((error: unknown) => {
        console.error('Vocabulary favorite change queued for retry:', error);
      });
    }
  }
  return (
    <section className="space-y-4" dir="rtl">
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث بالإنجليزية أو العربية…" className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-indigo-400" />
      <p className="text-xs text-slate-500">{visible.length} كلمة · {favorites.length} مفضلة</p>
      {visible.length === 0 ? <EmptyState title="لا توجد كلمات مطابقة" description={favoritesOnly ? 'أضف كلمات إلى المفضلة من قاموس المفردات لتظهر هنا.' : 'جرّب كلمة بحث أخرى.'} /> :
        <div className="grid gap-3 sm:grid-cols-2">
          {visible.map((word) => <article key={word.id} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-start gap-3">
              <span className="text-2xl">{word.emoji ?? '📘'}</span>
              <div className="min-w-0 flex-1">
                <p dir="ltr" className="text-left text-lg font-bold text-slate-900">{word.english}</p>
                <p className="mt-1 text-sm text-slate-600">{word.translation || 'لا توجد ترجمة في المصدر'}</p>
                {word.pronunciation?.ipa && <p dir="ltr" className="mt-1 text-left text-xs text-slate-400">{word.pronunciation.ipa}</p>}
                <div className="mt-3"><AudioActionButton text={word.english} audio={word.pronunciation?.audio} options={{ language: 'en', dialect: 'US' }} /></div>
                <p className="mt-2 text-xs text-slate-400">{word.packTitle} · {word.packLevel}</p>
              </div>
              <button type="button" disabled={!favoritesReady} onClick={() => toggleFavorite(word.id)} aria-label={favorites.includes(word.id) ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'} className="rounded-lg p-2 text-xl hover:bg-amber-50 disabled:cursor-wait disabled:opacity-50">{favorites.includes(word.id) ? '★' : '☆'}</button>
            </div>
          </article>)}
        </div>}
    </section>
  );
}

function StoryView({ stories, selectedId, onSelect, onPremium }: { stories: StoryContent[]; selectedId?: string; onSelect: (id: string) => void; onPremium: () => void }) {
  const { user } = useAuth();
  type V51StoryState = { fav: string[]; read: string[]; rd2: string[]; xp: number; today: number; coins: number; last: string; td: string };
  const readState = (): V51StoryState => {
    const fallback: V51StoryState = { fav: [], read: [], rd2: [], xp: 0, today: 0, coins: 0, last: '', td: '' };
    try {
      const raw: unknown = JSON.parse(readScopedValue(localStorage, getLearnerStorageKeys().state, getLearnerStorageKeys().state.endsWith('.guest') ? 'he1' : undefined) ?? 'null');
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
      const value = raw as Record<string, unknown>;
      return {
        ...fallback,
        fav: Array.isArray(value.fav) ? value.fav.filter((item): item is string => typeof item === 'string') : [],
        read: Array.isArray(value.read) ? value.read.filter((item): item is string => typeof item === 'string') : [],
        rd2: Array.isArray(value.rd2) ? value.rd2.filter((item): item is string => typeof item === 'string') : [],
        xp: typeof value.xp === 'number' && Number.isFinite(value.xp) ? value.xp : 0,
        today: typeof value.today === 'number' && Number.isFinite(value.today) ? value.today : 0,
        coins: typeof value.coins === 'number' && Number.isFinite(value.coins) ? value.coins : 0,
        last: typeof value.last === 'string' ? value.last : '',
        td: typeof value.td === 'string' ? value.td : '',
      };
    } catch { return fallback; }
  };
  const [sourceState, setSourceState] = useState<V51StoryState>(readState);
  const [cloudReadyOwner, setCloudReadyOwner] = useState<string | null>(user?.id ?? null);
  const [section, setSection] = useState<'home' | 'mine'>('home');
  const [level, setLevel] = useState('all');
  const [reading, setReading] = useState(false);
  const [showTranslation, setShowTranslation] = useState(false);
  const [fontSize, setFontSize] = useState(24);
  const [storySessionId, setStorySessionId] = useState<string | null>(null);
  const [storyCompleting, setStoryCompleting] = useState(false);
  const [storyCompletionError, setStoryCompletionError] = useState('');
  const storyCompletionOperationIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user?.id || !storySessionId || !reading || !selected) return;
    const pages = Array.from(document.querySelectorAll<HTMLElement>('[data-lingivo-story-page]'));
    if (!pages.length) return;
    const recorded = new Set<string>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.5) continue;
        const pageId = (entry.target as HTMLElement).dataset.lingivoStoryPage;
        const pageIndex = Number((entry.target as HTMLElement).dataset.lingivoStoryPageIndex);
        if (!pageId || recorded.has(pageId)) continue;
        recorded.add(pageId);
        void recordMeasuredLearningEvent(storySessionId, 'story_page', pageId, pageIndex)
          .catch((error: unknown) => {
            recorded.delete(pageId);
            console.error('Story page evidence will retry on revisit:', error);
          });
      }
    }, { threshold: [0.5] });
    pages.forEach((page) => observer.observe(page));
    return () => observer.disconnect();
  }, [user?.id, storySessionId, reading, selectedId]);

  useEffect(() => {
    if (!user?.id || !selectedId || !reading) { setStorySessionId(null); return; }
    let active = true;
    let sessionId: string | undefined;
    let heartbeatTimer: number | undefined;
    void startMeasuredLearningSession('story', selectedId).then((id) => {
      if (!active) {
        void endMeasuredLearningSession(id).catch((error: unknown) => console.error('Could not close inactive story session:', error));
        return;
      }
      sessionId = id;
      setStorySessionId(id);
      heartbeatTimer = window.setInterval(() => {
        if (document.visibilityState !== 'visible') return;
        void heartbeatMeasuredLearningSession(id).catch((error: unknown) => console.error('Story session heartbeat will retry:', error));
      }, 30000);
    }).catch((error: unknown) => {
      console.error('Server-measured story time is unavailable:', error);
      if (active) setStoryCompletionError('تعذر بدء جلسة القراءة السحابية. تحقق من الاتصال ثم أعد فتح القصة.');
    });
    return () => {
      active = false;
      if (heartbeatTimer !== undefined) window.clearInterval(heartbeatTimer);
      if (sessionId) void endMeasuredLearningSession(sessionId).catch((error: unknown) => console.error('Could not close story session:', error));
      setStorySessionId(null);
    };
  }, [user?.id, selectedId, reading]);
  useEffect(() => {
    if (!user?.id) { setCloudReadyOwner(null); return; }
    let active = true;
    setCloudReadyOwner(null);
    void retryLearnerContentFavorites(user.id).then(() => loadLearnerContentSnapshot(user.id)).then((remote) => {
      if (!active) return;
      const local = readState();
      const remoteCompleted = new Set(remote.stories.filter((item) => item.status === 'completed').map((item) => item.storyId));
      const remoteOpened = new Set(remote.stories.map((item) => item.storyId));
      const favorites = new Set(remote.storyFavorites.map((id) => 'st' + id));
      const merged: V51StoryState = {
        ...local,
        fav: [...favorites],
        read: [...new Set([...local.read, ...remoteOpened])],
        rd2: [...new Set([...local.rd2, ...remoteCompleted])],
      };
      setSourceState(merged);
      try {
        const key = getLearnerStorageKeys(user.id).state;
        const raw: unknown = JSON.parse(readScopedValue(localStorage, key) ?? '{}');
        const current = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
        localStorage.setItem(key, JSON.stringify({ ...current, fav: merged.fav, read: merged.read, rd2: merged.rd2 }));
      } catch { /* Keep merged cloud data in memory when local storage is unavailable. */ }
      setCloudReadyOwner(user.id);
    }).catch((error: unknown) => {
      console.error('Cloud story state could not be loaded; local progress was preserved:', error);
      if (active) setCloudReadyOwner(user.id);
    });
    return () => { active = false; };
  }, [user?.id]);
  useEffect(() => {
    if (!user?.id || cloudReadyOwner !== user.id) return;
    const completed = new Set(sourceState.rd2);
    const opened = new Set(sourceState.read);
    const snapshot = [...new Set([...opened, ...completed])].map((storyId) => ({
      storyId,
      status: completed.has(storyId) ? 'completed' as const : 'in_progress' as const,
      lastPosition: 0,
    }));
    void syncLearnerContentProgress(user.id, snapshot, []).catch((error: unknown) => {
      console.error('Story progress sync remains pending:', error);
    });
  }, [user?.id, cloudReadyOwner, sourceState.read, sourceState.rd2]);
  const selected = stories.find((story) => story.id === selectedId);
  const storyEmoji = (story: StoryContent) => typeof story.metadata?.emoji === 'string' ? story.metadata.emoji : '📖';
  const storyColor = (story: StoryContent) => typeof story.metadata?.color === 'string' ? story.metadata.color : '#d6e8ff';
  const storyCategory = (story: StoryContent) => typeof story.metadata?.category === 'string' ? story.metadata.category : 'Daily Life';
  const persist = (next: V51StoryState) => {
    setSourceState(next);
    try {
      const raw: unknown = JSON.parse(readScopedValue(localStorage, getLearnerStorageKeys().state, getLearnerStorageKeys().state.endsWith('.guest') ? 'he1' : undefined) ?? '{}');
      const current = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
      localStorage.setItem(getLearnerStorageKeys().state, JSON.stringify({ ...current, fav: next.fav, read: next.read, rd2: next.rd2, xp: next.xp, today: next.today, coins: next.coins, last: next.last, td: next.td }));
    } catch { /* Keep story navigation available for this session if storage is unavailable. */ }
  };
  const toggleFavorite = (story: StoryContent) => {
    const key = 'st' + story.id;
    const fav = sourceState.fav.includes(key) ? sourceState.fav.filter((item) => item !== key) : [...sourceState.fav, key];
    persist({ ...sourceState, fav });
    if (user?.id) {
      void setLearnerContentFavorite(user.id, 'story', story.id, !sourceState.fav.includes(key)).catch((error: unknown) => {
        console.error('Story favorite queued for retry:', error);
      });
    }
  };
  const openStory = (story: StoryContent) => {
    if (story.premium) { onPremium(); return; }
    const read = sourceState.read.includes(story.id) ? sourceState.read : [...sourceState.read, story.id];
    persist({ ...sourceState, read });
    setReading(false);
    setShowTranslation(false);
    setFontSize(24);
    onSelect(story.id);
  };
  const finishReading = async () => {
    if (!selected || storyCompleting) return;
    if (!sourceState.rd2.includes(selected.id)) {
      if (user?.id) {
        if (!storySessionId) {
          setStoryCompletionError('جارٍ تجهيز جلسة القراءة الآمنة. انتظر لحظة ثم أعد المحاولة.');
          return;
        }
        setStoryCompleting(true);
        setStoryCompletionError('');
        try {
          storyCompletionOperationIdRef.current ??= crypto.randomUUID();
          await completeV51Content('story', selected.id, storySessionId, storyCompletionOperationIdRef.current);
          storyCompletionOperationIdRef.current = null;
          persist({ ...sourceState, rd2: [...sourceState.rd2, selected.id] });
          setReading(false);
        } catch (error) {
          console.error('Story completion could not be verified:', error);
          setStoryCompletionError('يلزم وقت قراءة مسجّل من الخادم قبل اعتماد القصة ومكافأتها. واصل القراءة ثم أعد المحاولة.');
        } finally {
          setStoryCompleting(false);
        }
        return;
      }
      const today = new Date().toDateString();
      const todayXp = sourceState.td === today ? sourceState.today : !sourceState.td && sourceState.last === today ? sourceState.today : 0;
      persist({
        ...sourceState,
        rd2: [...sourceState.rd2, selected.id],
        xp: sourceState.xp + 15,
        today: todayXp + 15,
        td: today,
        coins: sourceState.coins + 5,
      });
    }
    setReading(false);
  };
  const visibleStories = stories.filter((story) => {
    const matchesLevel = section === 'mine' || level === 'all' || story.level === level;
    const matchesSection = section === 'home' || sourceState.fav.includes('st' + story.id) || sourceState.read.includes(story.id);
    return matchesLevel && matchesSection;
  });
  const levels = ['A1', 'A2', 'B1', 'B2'];
  const storyCard = (story: StoryContent) => {
    const isRead = sourceState.rd2.includes(story.id);
    const isFavorite = sourceState.fav.includes('st' + story.id);
    return <button key={story.id} type="button" onClick={() => openStory(story)} className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-right transition hover:border-blue-300 hover:shadow-sm" dir="rtl">
      <div className="relative flex min-h-24 items-center justify-center" style={{ background: storyColor(story) }}>
        <span className="text-5xl" aria-hidden="true">{storyEmoji(story)}</span>
        {isFavorite && <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2 py-1 text-sm">🔖</span>}
        {isRead && <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2 py-1 text-xs">✓ تمت القراءة</span>}
      </div>
      <div className="space-y-2 p-4">
        <p className="text-xs font-bold text-blue-700">{story.level} · {storyCategory(story)}{story.premium ? ' · 👑' : ''}</p>
        <h3 className="font-bold text-slate-900">{story.title}</h3>
        <p className="text-xs text-slate-500">{story.pages.length} فقرات · {isRead ? 'مقروءة' : 'قصة تعليمية'}</p>
      </div>
    </button>;
  };

  if (selected) {
    const totalWords = selected.pages.reduce((sum, page) => sum + page.text.trim().split(/\s+/).filter(Boolean).length, 0);
    const minutes = Math.max(1, Math.round(totalWords / 2.2 / 60));
    const isRead = sourceState.rd2.includes(selected.id);
    const isFavorite = sourceState.fav.includes('st' + selected.id);
    if (!reading) return <article className="space-y-4" dir="rtl">
      <button type="button" onClick={() => onSelect('')} className="text-sm font-semibold text-blue-700">‹ رجوع إلى القصص</button>
      <header className="overflow-hidden rounded-3xl" style={{ background: storyColor(selected) }}>
        <div className="flex items-center justify-between p-4">
          <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-bold">{selected.level}</span>
          <button type="button" onClick={() => toggleFavorite(selected)} aria-label={isFavorite ? 'إزالة من المفضلة' : 'حفظ القصة'} className="rounded-full bg-white/90 px-3 py-2 text-lg">{isFavorite ? '🔖' : '📑'}</button>
        </div>
        <div className="px-6 pb-7 pt-2 text-center">
          <div className="text-6xl">{storyEmoji(selected)}</div>
          <h2 className="mt-3 text-2xl font-black text-slate-900" dir="ltr">{selected.title}</h2>
        </div>
      </header>
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <span className="rounded-full bg-slate-100 px-3 py-1">{selected.level}</span>
        <span className="rounded-full bg-slate-100 px-3 py-1">{storyCategory(selected)}</span>
        <span className="mr-auto">🎧 {minutes} دقيقة تقريبًا</span>
      </div>
      <button type="button" onClick={() => setReading(true)} className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-right font-bold text-slate-800">
        <span className="text-2xl">📄</span><span className="flex-1">اقرأ القصة</span><span>←</span>
      </button>
      <div className="flex items-start gap-3 rounded-2xl bg-blue-50 p-4 text-sm leading-6 text-blue-900">
        <span className="text-xl">✏️</span>
        <div><b>الاختبار القصير</b><p className="mt-1">{isRead ? 'تم فتح القصة بعد إتمام القراءة؛ ربط الاختبار بمحرك التمارين الأصلي ما زال ضمن الأعمال المتبقية.' : 'اقرأ القصة أولًا لفتح الاختبار.'}</p></div>
        <span className="mr-auto">{isRead ? '🔒' : '🔒'}</span>
      </div>
    </article>;

    return <article className="space-y-4" dir="rtl">
      <div className="sticky top-0 z-10 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 p-3 backdrop-blur">
        <button type="button" onClick={() => setReading(false)} className="rounded-xl px-2 py-2 text-sm font-bold text-blue-700">‹ رجوع</button>
        <b className="min-w-0 flex-1 truncate text-sm" dir="ltr">{selected.title}</b>
        <button type="button" onClick={() => setShowTranslation((value) => !value)} aria-pressed={showTranslation} className="rounded-xl bg-slate-100 px-3 py-2 text-sm font-bold">{showTranslation ? 'إخفاء الترجمة' : 'الترجمة'}</button>
      </div>
      <div className="flex items-center justify-between rounded-xl bg-slate-100 px-3 py-2">
        <span className="text-xs text-slate-600">حجم النص</span>
        <div className="flex gap-2">
          <button type="button" onClick={() => setFontSize((value) => Math.max(20, value - 3))} aria-label="تصغير النص" className="rounded-lg bg-white px-3 py-1 font-bold">A−</button>
          <button type="button" onClick={() => setFontSize((value) => Math.min(40, value + 3))} aria-label="تكبير النص" className="rounded-lg bg-white px-3 py-1 font-bold">A+</button>
        </div>
      </div>
      <h2 className="text-center text-xl font-black" dir="ltr">{selected.title}</h2>
      {selected.pages.map((page, index) => <section key={page.id} data-lingivo-story-page={page.id} data-lingivo-story-page-index={index} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <p className="text-xs text-slate-400">الفقرة {index + 1} / {selected.pages.length}</p>
        <p dir="ltr" className="text-left font-medium leading-[1.9] text-slate-900" style={{ fontSize }}>{page.text}</p>
        {showTranslation && page.translation && <p className="border-t border-slate-100 pt-3 text-right leading-8 text-slate-600">{page.translation}</p>}
        <div className="flex justify-start"><AudioActionButton text={page.text} audio={page.audio} options={{ language: 'en', dialect: 'US' }} /></div>
      </section>)}
      {storyCompletionError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{storyCompletionError}</p>}
      <button type="button" onClick={() => void finishReading()} disabled={isRead || storyCompleting || (!!user?.id && !storySessionId)} className="w-full rounded-2xl bg-blue-600 px-5 py-4 font-bold text-white disabled:bg-slate-400">
        {isRead ? '✓ تمت القراءة سابقًا' : storyCompleting ? 'جارٍ التحقق والحفظ…' : user?.id ? 'أنهيت القراءة · تحقق واستلم المكافأة' : 'أنهيت القراءة · +15 XP'}
      </button>
      <p className="text-center text-xs text-slate-500">{isRead ? 'تم تسجيل إكمال هذه القصة من قبل.' : 'للحساب المسجل، تُعتمد القراءة وتُمنح 15 XP و5 عملات بعد تحقق جلسة القراءة من الخادم.'}</p>
    </article>;
  }

  return <section className="space-y-4" dir="rtl">
    <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
      <button type="button" onClick={() => setSection('home')} className={section === 'home' ? 'rounded-xl bg-white px-3 py-3 text-sm font-bold text-blue-700 shadow-sm' : 'rounded-xl px-3 py-3 text-sm font-semibold text-slate-600'}>الرئيسية</button>
      <button type="button" onClick={() => setSection('mine')} className={section === 'mine' ? 'rounded-xl bg-white px-3 py-3 text-sm font-bold text-blue-700 shadow-sm' : 'rounded-xl px-3 py-3 text-sm font-semibold text-slate-600'}>مساحتي</button>
    </div>
    {section === 'home' && <div className="flex flex-wrap gap-2">
      {['all', ...levels].map((item) => <button key={item} type="button" onClick={() => setLevel(item)} className={level === item ? 'rounded-full bg-blue-600 px-4 py-2 text-sm font-bold text-white' : 'rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600'}>{item === 'all' ? 'الكل' : item}</button>)}
    </div>}
    {section === 'home' && level === 'all' && <div className="grid gap-3 sm:grid-cols-3">{stories.slice(0, 3).map(storyCard)}</div>}
    {section === 'mine' ? <>
      <section className="space-y-3"><h3 className="text-lg font-black text-slate-900">المفضلة</h3><div className="grid gap-3 sm:grid-cols-2">{visibleStories.filter((story) => sourceState.fav.includes('st' + story.id)).map(storyCard)}</div>{!visibleStories.some((story) => sourceState.fav.includes('st' + story.id)) && <p className="text-center text-sm text-slate-500">يمكنك حفظ قصة في المفضلة لقراءتها لاحقًا.</p>}</section>
      <section className="space-y-3"><h3 className="text-lg font-black text-slate-900">قُرئت مؤخرًا</h3><div className="grid gap-3 sm:grid-cols-2">{visibleStories.filter((story) => sourceState.read.includes(story.id)).map(storyCard)}</div>{!visibleStories.some((story) => sourceState.read.includes(story.id)) && <p className="text-center text-sm text-slate-500">لم تقرأ أي قصة بعد.</p>}</section>
    </> : levels.filter((item) => level === 'all' || level === item).map((item) => {
      const group = visibleStories.filter((story) => story.level === item);
      if (!group.length) return null;
      const completed = group.filter((story) => sourceState.rd2.includes(story.id)).length;
      return <section key={item} className="space-y-3">
        <div><h3 className="text-lg font-black text-slate-900">مستوى {item}</h3><p className="text-xs text-slate-500">{item === 'A1' ? 'قصص قصيرة' : item === 'A2' ? 'قصص متوسطة' : item === 'B1' ? 'قصص أطول' : 'قصص متقدمة'} · {completed}/{group.length} مقروءة</p></div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-500" style={{ width: group.length ? completed / group.length * 100 + '%' : '0%' }} /></div>
        <div className="grid gap-3 sm:grid-cols-2">{group.map(storyCard)}</div>
      </section>;
    })}
    {section === 'home' && visibleStories.length === 0 && <EmptyState title="لا توجد قصص في هذا المستوى" description="اختر مستوى آخر لعرض القصص المتاحة." />}
    <p className="text-xs leading-6 text-slate-500">المحتوى مأخوذ من ملفات القصص المستخرجة من Lingivo v51. لا تُنشأ أسئلة اختبار غير موجودة في المصدر.</p>
  </section>;
}

type RoleplayTurn = [string, string, Array<[string, string]>, Array<[string, string]>];
type RoleplaySource = { n: string; e: string; p: number; t: string; d: string; c: string; ms?: string; g?: string; sc?: string[]; dk?: boolean; end: [string, string]; T: RoleplayTurn[] };
type RoleplayMessage = { u?: 1; b?: 1; tip?: string; t: string; ar?: string; show?: boolean };
type RoleplaySession = { i: number; m: RoleplayMessage[]; tr: number; xp: number; w: number; mine: Array<[string, string]>; mood: string; call: boolean; done: boolean; hint: boolean };
const ROLEPLAY_GENERIC_REPLIES = ['I see!', 'That sounds great.', 'Interesting!', 'Oh, really? Nice.', 'Good answer!'];

function roleplaySource(dialogue: DialogueContent): RoleplaySource | null {
  const raw = dialogue.metadata?.sourceData;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.n !== 'string' || typeof value.e !== 'string' || typeof value.t !== 'string' ||
      typeof value.d !== 'string' || typeof value.c !== 'string' || !Array.isArray(value.T) ||
      !Array.isArray(value.end) || typeof value.end[0] !== 'string' || typeof value.end[1] !== 'string') return null;
  return value as unknown as RoleplaySource;
}
function readHe1(): Record<string, unknown> {
  try {
    const raw: unknown = JSON.parse(readScopedValue(localStorage, getLearnerStorageKeys().state, getLearnerStorageKeys().state.endsWith('.guest') ? 'he1' : undefined) ?? '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  } catch { return {}; }
}
function ImmersionRoleplayView({ dialogue, source, onBack }: { dialogue: DialogueContent; source: RoleplaySource; onBack: () => void }) {
  const { user } = useAuth();
  const initialSession = (): RoleplaySession => {
    const state = readHe1();
    const root = state.chp && typeof state.chp === 'object' && !Array.isArray(state.chp) ? state.chp as Record<string, unknown> : {};
    const saved = root[dialogue.id];
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      const value = saved as Record<string, unknown>;
      const messages = Array.isArray(value.m) ? value.m.filter((item): item is RoleplayMessage =>
        !!item && typeof item === 'object' && !Array.isArray(item) && typeof (item as Record<string, unknown>).t === 'string') : [];
      const mine = Array.isArray(value.mine) ? value.mine.filter((item): item is [string, string] =>
        Array.isArray(item) && typeof item[0] === 'string' && typeof item[1] === 'string') : [];
      return { i: typeof value.i === 'number' ? Math.max(0, Math.min(source.T.length - 1, value.i)) : 0,
        m: messages, tr: typeof value.tr === 'number' ? value.tr : 0, xp: typeof value.xp === 'number' ? value.xp : 0,
        w: typeof value.w === 'number' ? value.w : 0, mine, mood: typeof value.mood === 'string' ? value.mood : '',
        call: value.call === true, done: value.done === true, hint: false };
    }
    return { i: 0, m: [], tr: 0, xp: 0, w: 0, mine: [], mood: '', call: false, done: false, hint: false };
  };
  const [session, setSession] = useState<RoleplaySession>(initialSession);
  const [rewardError, setRewardError] = useState('');
  const [rewardBusy, setRewardBusy] = useState(false);
  const [rewardClaimed, setRewardClaimed] = useState(false);
  const [cloudReward, setCloudReward] = useState<{ xp: number; coins: number; stars?: number; trust?: number } | null>(null);
  const [rewardClaimReady, setRewardClaimReady] = useState(!user?.id);
  useEffect(() => {
    if (!user?.id) {
      setRewardClaimReady(true);
      return;
    }
    let active = true;
    setRewardClaimReady(false);
    void hasV51DialogueRewardClaim(user.id, dialogue.id).then((claimed) => {
      if (!active) return;
      setRewardClaimed(claimed);
      setRewardClaimReady(true);
    }).catch((error: unknown) => {
      if (!active) return;
      console.error('Could not check trusted dialogue reward status:', error);
      setRewardClaimReady(true);
    });
    return () => { active = false; };
  }, [user?.id, dialogue.id]);
  useEffect(() => {
    if (!user?.id) return;
    void syncLearnerContentProgress(user.id, [], [{
      dialogueId: dialogue.id,
      status: session.done ? 'completed' : 'in_progress',
      completionCount: session.done ? 1 : 0,
    }]).catch((error: unknown) => {
      console.error('Immersion progress sync remains pending:', error);
    });
  }, [user?.id, dialogue.id, session.done, session.i]);
  const [draft, setDraft] = useState('');
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const botTimerRef = useRef<number | null>(null);
  const [slowSpeech, setSlowSpeech] = useState(() => readHe1().sl === true);
  const [resumed] = useState(() => {
    const root = readHe1().chp;
    return !!root && typeof root === 'object' && !Array.isArray(root) && !!(root as Record<string, unknown>)[dialogue.id];
  });
  const sessionRef = useRef(session);
  const submitRef = useRef<(text: string, fromHint?: boolean) => void>(() => {});
  const micRef = useRef<() => void>(() => {});
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef(true);
  const learningSessionIdRef = useRef<string | null>(null);
  const learningSessionStartedRef = useRef(false);
  const learningSessionPromiseRef = useRef<Promise<string | null> | null>(null);
  const learningEventPromiseRef = useRef<Promise<void> | null>(null);
  const pendingRoleplayTurnsRef = useRef<Array<{ turnIndex: number; responseText: string; usedHint: boolean }>>([]);
  const learningHeartbeatTimerRef = useRef<number | null>(null);
  const update = (next: RoleplaySession) => { sessionRef.current = next; setSession(next); };
  const persist = useCallback((patch: Record<string, unknown>) => {
    try { localStorage.setItem(getLearnerStorageKeys().state, JSON.stringify({ ...readHe1(), ...patch })); } catch { /* Local session remains available. */ }
  }, []);
  useEffect(() => {
    if (session.done) return;
    const root = readHe1();
    const old = root.chp && typeof root.chp === 'object' && !Array.isArray(root.chp)
      ? root.chp as Record<string, unknown> : {};
    persist({ chp: { ...old, [dialogue.id]: {
      i: session.i, m: session.m, tr: session.tr, xp: session.xp, w: session.w,
      mine: session.mine, mood: session.mood, call: session.call, done: session.done,
    } } });
  }, [session, dialogue.id, persist]);
  const startDialogueLearningSession = (): Promise<string | null> => {
    if (!user?.id) return Promise.resolve(null);
    if (learningSessionIdRef.current) return Promise.resolve(learningSessionIdRef.current);
    if (learningSessionPromiseRef.current) return learningSessionPromiseRef.current;
    learningSessionStartedRef.current = true;
    const pending = startMeasuredLearningSession('dialogue', dialogue.id).then((id) => {
      if (!activeRef.current) {
        void endMeasuredLearningSession(id).catch((error: unknown) => console.error('Could not close inactive dialogue session:', error));
        return null;
      }
      learningSessionIdRef.current = id;
      learningHeartbeatTimerRef.current = window.setInterval(() => {
        if (document.visibilityState !== 'visible') return;
        void heartbeatMeasuredLearningSession(id).catch((error: unknown) => console.error('Dialogue session heartbeat will retry:', error));
      }, 30000);
      return id;
    }).catch((error: unknown) => {
      learningSessionStartedRef.current = false;
      console.error('Server-measured dialogue time is unavailable:', error);
      return null;
    }).finally(() => { learningSessionPromiseRef.current = null; });
    learningSessionPromiseRef.current = pending;
    return pending;
  };
  const flushRoleplayTurnEvidence = async () => {
    if (!user?.id || pendingRoleplayTurnsRef.current.length === 0) return;
    const id = await startDialogueLearningSession();
    if (!id) throw new Error('The server-measured roleplay session is unavailable.');
    while (pendingRoleplayTurnsRef.current.length) {
      const item = pendingRoleplayTurnsRef.current[0];
      if (item.usedHint) await recordRoleplayHint(id, dialogue.id, item.turnIndex);
      await recordRoleplayTurnEvidence(id, dialogue.id, item.turnIndex, item.responseText);
      pendingRoleplayTurnsRef.current.shift();
    }
  };
  const claimDialogueReward = async () => {
    if (!user?.id) return;
    if (!rewardClaimReady) {
      setRewardError('جارٍ التحقق من حالة مكافأة الحوار. انتظر لحظة ثم أعد المحاولة.');
      return;
    }
    if (rewardClaimed) return;
    const id = await startDialogueLearningSession();
    if (!id) {
      setRewardError('تعذر تجهيز جلسة الحوار الآمنة. أعد المحاولة.');
      return;
    }
    if (rewardBusy || rewardClaimed) return;
    setRewardBusy(true);
    setRewardError('');
    try {
      if (learningEventPromiseRef.current) await learningEventPromiseRef.current.catch(() => undefined);
      await flushRoleplayTurnEvidence();
      const completed = await completeV51Content('dialogue', dialogue.id, id);
      setCloudReward(completed.reward);
      setRewardClaimed(true);
      const root = readHe1();
      const saved = root.chp && typeof root.chp === 'object' && !Array.isArray(root.chp)
        ? { ...(root.chp as Record<string, unknown>) } : {};
      delete saved[dialogue.id];
      persist({ chp: saved });
    } catch (error) {
      console.error('Dialogue completion reward could not be verified:', error);
      setRewardError('لم يكتمل وقت الحوار المسجّل بعد. اترك جلسة الحوار مفتوحة ثم أعد التحقق.');
    } finally {
      setRewardBusy(false);
    }
  };
  useEffect(() => () => {
    activeRef.current = false;
    if (learningHeartbeatTimerRef.current !== null) window.clearInterval(learningHeartbeatTimerRef.current);
    if (learningSessionIdRef.current) {
      void endMeasuredLearningSession(learningSessionIdRef.current).catch((error: unknown) => console.error('Could not close dialogue session:', error));
    }
  }, []);
  const speak = (text: string, autoListen = true) => {
    let completed = false;
    let fallbackTimer: number | null = null;
    const onSpeechEnd = () => {
      if (completed) return;
      completed = true;
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      if (autoListen && activeRef.current && sessionRef.current.call && !sessionRef.current.done) micRef.current();
    };
    const speechState = readHe1();
    void audioService.play({
      text,
      options: { language: 'en-US', rate: speechState.sl === true ? 0.65 : 0.92, pitch: source.p },
    }).then(onSpeechEnd).catch(() => {
      if (autoListen) window.setTimeout(onSpeechEnd, 1200);
    });
    if (autoListen) {
      fallbackTimer = window.setTimeout(() => {
        audioService.stop();
        onSpeechEnd();
      }, Math.max(3000, text.length * 130) + 2500);
    }
  };
  const speakRef = useRef(speak);
  speakRef.current = speak;
  const initialSpeechRef = useRef({
    text: resumed ? session.m.slice().reverse().find((message) => message.b && message.t)?.t : source.T[0][0],
    translation: source.T[0][1],
    delay: resumed ? 0 : 900,
  });
  const finish = (completed: RoleplaySession) => {
    const state = readHe1();
    const stars = 1 + Number(completed.tr >= 40) + Number(completed.tr >= 75);
    const oldStars = state.cs && typeof state.cs === 'object' && !Array.isArray(state.cs) ? state.cs as Record<string, unknown> : {};
    const oldCounts = state.cc && typeof state.cc === 'object' && !Array.isArray(state.cc) ? state.cc as Record<string, unknown> : {};
    const saved = state.chp && typeof state.chp === 'object' && !Array.isArray(state.chp) ? { ...(state.chp as Record<string, unknown>) } : {};
    if (user?.id && !rewardClaimed) {
      saved[dialogue.id] = {
        i: completed.i, m: completed.m, tr: completed.tr, xp: completed.xp,
        w: completed.w, mine: completed.mine, mood: completed.mood,
        call: completed.call, done: true,
      };
    } else {
      delete saved[dialogue.id];
    }
    const lessonId = dialogue.id.startsWith('L_') ? dialogue.id.slice(2) : null;
    const oldProgress = state.lp && typeof state.lp === 'object' && !Array.isArray(state.lp) ? state.lp as Record<string, unknown> : {};
    const oldMastery = state.dm && typeof state.dm === 'object' && !Array.isArray(state.dm) ? state.dm as Record<string, unknown> : {};
    const progress = lessonId && typeof oldProgress[lessonId] === 'number' ? oldProgress[lessonId] as number : 0;
    const progressBonus = lessonId && progress < 4 ? 10 : 0;
    const today = new Date().toDateString();
    const dailyCoinBonus = lessonId && state.imd !== today ? 10 : 0;
    const todayBase = state.td === today ? (typeof state.today === 'number' ? state.today : 0)
      : !state.td && state.last === today ? (typeof state.today === 'number' ? state.today : 0) : 0;
    if (user?.id) void claimDialogueReward();
    const result = { ...state,
      xp: (typeof state.xp === 'number' ? state.xp : 0) + (user?.id ? 0 : completed.xp + 20 + progressBonus),
      today: todayBase + (user?.id ? 0 : completed.xp + progressBonus),
      td: today,
      coins: (typeof state.coins === 'number' ? state.coins : 0) + (user?.id ? 0 : stars * 3 + 5 + dailyCoinBonus),
      sw: (typeof state.sw === 'number' ? state.sw : 0) + completed.w,
      cn: (typeof state.cn === 'number' ? state.cn : 0) + 1,
      cs: { ...oldStars, [dialogue.id]: Math.max(typeof oldStars[dialogue.id] === 'number' ? oldStars[dialogue.id] as number : 0, stars) },
      cc: { ...oldCounts, [dialogue.id]: (typeof oldCounts[dialogue.id] === 'number' ? oldCounts[dialogue.id] as number : 0) + 1 },
      ...(lessonId ? {
        lp: { ...oldProgress, [lessonId]: Math.max(progress, 4) },
        dm: { ...oldMastery, [lessonId]: Math.max(typeof oldMastery[lessonId] === 'number' ? oldMastery[lessonId] as number : 0, stars) },
        imd: dailyCoinBonus ? today : state.imd,
      } : {}),
      chp: saved,
    };
    try { localStorage.setItem(getLearnerStorageKeys().state, JSON.stringify(result)); } catch { /* Completion stays visible in this session. */ }
    setThinking(false);
    update({ ...completed, done: true, hint: false, mood: '😍' });
    audioService.stop();
  };
  const deliverBotReply = (base: RoleplaySession, botText: string, translation?: string, completed = false) => {
    update(base);
    setThinking(true);
    if (botTimerRef.current !== null) window.clearTimeout(botTimerRef.current);
    botTimerRef.current = window.setTimeout(() => {
      botTimerRef.current = null;
      const delivered: RoleplaySession = { ...sessionRef.current, m: [...sessionRef.current.m, { b: 1, t: botText, ...(translation ? { ar: translation } : {}) }] };
      setThinking(false);
      if (completed) finish(delivered); else update(delivered);
      speakRef.current(botText);
    }, 900);
  };
  const submit = (rawText: string, fromHint = false) => {
    const current = sessionRef.current;
    const text = rawText.trim();
    if (!text || current.done) return;
    if (user?.id && !rewardClaimed && !rewardClaimReady) {
      setRewardError('جارٍ التحقق من حالة مكافأة الحوار. انتظر لحظة ثم أعد المحاولة.');
      return;
    }
    setDraft('');
    const messages: RoleplayMessage[] = [...current.m, { u: 1, t: text }];
    if (/[\u0600-\u06FF]/.test(text)) {
      const response = 'Please try in English. Tap the lightbulb for ideas!';
      deliverBotReply({ ...current, hint: false, m: messages }, response); return;
    }
    const turn = source.T[current.i];
    const count = text.split(/\s+/).filter(Boolean).length;
    if (count <= 4 && /repeat|again|pardon|what\?|sorry\?/i.test(text)) {
      const response = 'Sure, I will say it again. ' + turn[0];
      deliverBotReply({ ...current, hint: false, m: messages }, response, turn[1]); return;
    }
    if (count <= 4 && /don.?t know|help|idea/i.test(text)) {
      const response = 'No problem! Look at the ideas below.';
      deliverBotReply({ ...current, hint: true, m: messages }, response); return;
    }
    if (user?.id && !rewardClaimed) {
      pendingRoleplayTurnsRef.current.push({ turnIndex: current.i, responseText: text, usedHint: fromHint });
      learningEventPromiseRef.current = (learningEventPromiseRef.current ?? Promise.resolve())
        .catch(() => undefined)
        .then(flushRoleplayTurnEvidence)
        .catch((error: unknown) => {
          console.error('Verified roleplay turn evidence could not be recorded:', error);
          setRewardError('تعذر تسجيل إجابتك على الخادم. ستتم إعادة المحاولة قبل اعتماد المكافأة.');
          throw error;
        });
    }
    if (count < 3 && !fromHint) messages.push({ tip: '💡 جرّب جملة كاملة، مثل: ' + (turn[2][0]?.[0] ?? ''), t: '' });
    let matched = turn[3].find((item) => { try { return new RegExp(item[0], 'i').test(text); } catch { return false; } });
    if (dialogue.id.startsWith('L_')) {
      const expectedWords: string[] = turn[2][0]?.[0].toLowerCase().match(/[a-z']+/g) ?? [];
      const userWords: string[] = text.toLowerCase().match(/[a-z']+/g) ?? [];
      const percentage = expectedWords.length ? Math.round(expectedWords.filter((word) => userWords.includes(word)).length / expectedWords.length * 100) : 0;
      matched = percentage >= 50 ? ['', 'Perfect!'] : undefined;
      messages.push({ tip: '🎯 تطابق جملتك مع النموذج: ' + percentage + '%' + (percentage < 50 ? ' — النموذج: ' + (turn[2][0]?.[0] ?? '') : ''), t: '' });
    }
    const reply = matched ? matched[1] : ROLEPLAY_GENERIC_REPLIES[Math.floor(Math.random() * ROLEPLAY_GENERIC_REPLIES.length)];
    const nextTrust = Math.min(100, current.tr + (matched ? 18 : 6) + (count >= 4 ? 6 : 0) - (fromHint ? 3 : 0));
    const nextXp = current.xp + (fromHint ? 4 : count >= 3 ? 8 : 3);
    const nextWords = current.w + count;
    const mine: Array<[string, string]> = [...current.mine, [text, turn[2][0]?.[0] ?? '']];
    const nextIndex = current.i + 1;
    const completed = nextIndex >= source.T.length;
    const botText = completed ? reply + ' ' + source.end[0] : reply + ' ' + source.T[nextIndex][0];
    const botTranslation = completed ? source.end[1] : source.T[nextIndex][1];
    const next: RoleplaySession = { ...current, i: completed ? current.i : nextIndex,
      m: messages, tr: nextTrust, xp: nextXp,
      w: nextWords, mine, mood: matched ? '😍' : '🤔', hint: false, done: false };
    deliverBotReply(next, botText, botTranslation, completed);
  };
  submitRef.current = submit;
  const startMic = () => {
    if (listening || thinking || sessionRef.current.done) return;
    audioService.stop();
    setListening(true);
    void (async () => {
      try {
        const permitted = await speechService.requestPermission();
        if (!permitted) throw new Error('تم رفض إذن الميكروفون أو التعرف على الكلام.');
        const transcript = await speechService.startRecognition({ language: 'en-US', continuous: false, interimResults: false, maxAlternatives: 1 });
        if (activeRef.current && transcript.trim()) submitRef.current(transcript);
      } catch (cause) {
        if (activeRef.current) {
          const message = cause instanceof Error ? cause.message : 'تعذّر استخدام الميكروفون. تحقق من الإذن أو اكتب إجابتك.';
          update({ ...sessionRef.current, m: [...sessionRef.current.m, { tip: '🎤 ' + message, t: '🎤 ' + message }] });
        }
      } finally {
        if (activeRef.current) setListening(false);
      }
    })();
  };
  micRef.current = startMic;
  useEffect(() => { sessionRef.current = session; }, [session]);
  useEffect(() => {
    const container = chatScrollRef.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [session.m, thinking]);
  useEffect(() => {
    const initial = initialSpeechRef.current;
    const text = initial.text;
    if (!text) return;
    if (!resumed) setThinking(true);
    const timer = window.setTimeout(() => {
      if (!resumed) {
        update({ ...sessionRef.current, m: [...sessionRef.current.m, { b: 1, t: text, ar: initial.translation }] });
        setThinking(false);
      }
      speakRef.current(text, !resumed);
    }, initial.delay);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
      if (botTimerRef.current !== null) window.clearTimeout(botTimerRef.current);
      speechService.stopRecognition();
      audioService.stop();
    };
  }, []);
  const toggleCallMode = () => {
    const enabled = !sessionRef.current.call;
    const tip = enabled ? 'وضع المكالمة مفعّل: سيستمع لك تلقائيًا' : 'تم إيقاف وضع المكالمة';
    update({ ...sessionRef.current, call: enabled, m: [...sessionRef.current.m, { tip, t: '' }] });
  };
  const toggleSpeechSpeed = () => {
    const next = readHe1().sl !== true;
    persist({ sl: next });
    setSlowSpeech(next);
  };
  useEffect(() => {
    if (session.done && user?.id && rewardClaimReady && !rewardClaimed && !rewardBusy && !rewardError) {
      void claimDialogueReward();
    }
  }, [session.done, user?.id, rewardClaimReady, rewardClaimed, rewardBusy, rewardError]);
  const close = async () => {
    const current = sessionRef.current;
    if (!current.done) {
      const root = readHe1();
      const old = root.chp && typeof root.chp === 'object' && !Array.isArray(root.chp) ? root.chp as Record<string, unknown> : {};
      persist({ chp: { ...old, [dialogue.id]: { i: current.i, m: current.m, tr: current.tr, xp: current.xp, w: current.w, mine: current.mine, mood: current.mood, call: current.call } } });
    }
    if (user?.id && !rewardClaimed && pendingRoleplayTurnsRef.current.length) {
      try {
        if (learningEventPromiseRef.current) await learningEventPromiseRef.current.catch(() => undefined);
        await flushRoleplayTurnEvidence();
      } catch (error) {
        console.error('Could not flush roleplay evidence before closing:', error);
        setRewardError('تعذر حفظ إجابات الحوار على الخادم. أبقِ الشاشة مفتوحة ثم أعد المحاولة.');
        return;
      }
    }
    activeRef.current = false;
    if (botTimerRef.current !== null) { window.clearTimeout(botTimerRef.current); botTimerRef.current = null; }
    speechService.stopRecognition();
    audioService.stop();
    onBack();
  };
  const pause = () => {
    if (thinking) return;
    void close();
  };
  const currentTurn = source.T[Math.min(session.i, source.T.length - 1)];
  const stars = 1 + Number(session.tr >= 40) + Number(session.tr >= 75);
  const mission = source.ms ?? source.t;
  const sceneIcons = source.sc?.length ? source.sc : [source.e, '💬', '✨'];
  return <section className={`chov ${source.dk ? 'dk' : 'chlt'}`} dir="rtl" style={{ background: source.g ?? source.c, color: source.dk ? '#fff' : '#222' }}>
    <div className="chsc">{Array.from({ length: 5 }, (_, index) => <span key={index} style={{ left: (index * 22 + 4) + '%', animationDelay: (index * 1.6) + 's' }}>{sceneIcons[index % sceneIcons.length]}</span>)}</div>
    <header className="chhd">
      <button type="button" onClick={close} disabled={rewardBusy} aria-label="إغلاق المحادثة">&#x2715;</button>
      <span className={`cav ${thinking ? 'tk' : ''}`}>{source.e}<i>{session.mood}</i></span>
      <div><b>{source.n} {session.mood}</b><small>{thinking ? 'يكتب…' : 'متصل'} · سؤال {Math.min(session.i + 1, source.T.length)} / {source.T.length}</small></div>
      {!session.done && <button type="button" onClick={pause} disabled={thinking || rewardBusy} aria-label="إيقاف مؤقت" title="إيقاف مؤقت">&#x23F8;</button>}
      <button type="button" onClick={toggleCallMode} aria-label="وضع المكالمة">{session.call ? String.fromCodePoint(0x1F4DE, 0x2705) : String.fromCodePoint(0x1F4DE)}</button>
      <button type="button" onClick={toggleSpeechSpeed} aria-label={slowSpeech ? 'إلغاء إبطاء النطق' : 'إبطاء النطق'}>{slowSpeech ? String.fromCodePoint(0x1F422) : String.fromCodePoint(0x1F407)}</button>
    </header>
    <div className="chms">
      &#x1F3AF; {mission}
      <div className="ch-progress"><i style={{ width: String(session.tr) + '%' }} /></div>
      <small>ثقة {source.n}: {session.tr}% · {session.mine.length} ردود · {session.w} كلمات</small>
    </div>
    <div ref={chatScrollRef} className="chm">
      {resumed && <div className="cht">استكملنا المحادثة المحفوظة من حيث توقفت.</div>}
      {session.m.map((message, index) => message.tip
        ? <div key={index} className="cht">{message.tip}</div>
        : message.u
          ? <div key={index} className="chb u">{message.t}</div>
          : <article key={index} className="chb b">
            <span>{message.t}</span>
            <div className="cha">
              <button type="button" onClick={() => speak(message.t, false)} aria-label="استمع إلى الجملة">&#x1F50A;</button>
              {message.ar && <button type="button" onClick={() => update({ ...sessionRef.current, m: sessionRef.current.m.map((item, itemIndex) => itemIndex === index ? { ...item, show: !item.show } : item) })} aria-label="عرض الترجمة">ع</button>}
            </div>
            {message.show && message.ar && <div className="chr">{message.ar}</div>}
          </article>)}
      {thinking && <div className="chb b">• • •</div>}
      {session.done && <div className="chs">
        <b>أحسنت! اكتملت المهمة</b>
        <div className="ch-stars">{'⭐'.repeat(user?.id && cloudReward?.stars ? cloudReward.stars : stars)}{'☆'.repeat(3 - (user?.id && cloudReward?.stars ? cloudReward.stars : stars))}</div>
        <div>ثقة {source.n} بك: {user?.id && cloudReward?.trust !== undefined ? cloudReward.trust : session.tr}%</div>
        <div>{user?.id ? cloudReward ? `مكافأتك المعتمدة: +${cloudReward.xp} XP و+${cloudReward.coins} عملة` : rewardClaimed ? 'تم اعتماد مكافأة الحساب السحابي' : 'مكافأة الحساب السحابي بانتظار التحقق من إجاباتك' : '+' + session.xp + ' XP'} · {session.mine.length} ردود · {session.w} كلمة قلتها</div>
        {user?.id && <div className="mt-3 space-y-2 rounded-xl bg-white/80 p-3 text-sm">
          <button type="button" disabled={rewardBusy || rewardClaimed} onClick={() => void claimDialogueReward()} className="rounded-lg bg-indigo-600 px-4 py-2 font-bold text-white disabled:bg-emerald-600">
            {rewardBusy ? 'جارٍ التحقق…' : rewardClaimed ? '✓ تم اعتماد المكافأة' : 'اعتماد المكافأة السحابية'}
          </button>
          {rewardError && <p role="alert" className="text-rose-700">{rewardError}</p>}
        </div>}
        <b>مراجعة جملك:</b>
        {session.mine.map((item, index) => <div key={index} className="chq"><span dir="ltr">{item[0]}</span><br /><small>{item[1]}</small></div>)}
        <button type="button" disabled={rewardBusy || (!!user?.id && !rewardClaimed)} onClick={() => {
          const root = readHe1(), saved = root.chp && typeof root.chp === 'object' && !Array.isArray(root.chp) ? { ...(root.chp as Record<string, unknown>) } : {};
          delete saved[dialogue.id]; persist({ chp: saved }); setDraft(''); setCloudReward(null);
          deliverBotReply({ i: 0, m: [], tr: 0, xp: 0, w: 0, mine: [], mood: '', call: false, done: false, hint: false }, source.T[0][0], source.T[0][1]);
        }} className="chx">&#x1F501; أعد المحادثة</button>
      </div>}
    </div>
    {!session.done && <>
      {session.hint && <div className="chh2">{currentTurn[2].map((item, index) =>
        <button key={index} type="button" disabled={thinking} onClick={() => submit(item[0], true)}>
          <span dir="ltr">{item[0]}</span><small>{item[1]}</small>
        </button>)}</div>}
      <div className="chi">
        <button type="button" disabled={thinking} onClick={() => update({ ...sessionRef.current, hint: !sessionRef.current.hint })} aria-label="عرض التلميحات">&#x1F4A1;</button>
        <input value={draft} disabled={thinking} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') submit(draft); }} placeholder="اكتب ردك بالإنجليزية…" dir="auto" />
        <button type="button" onClick={startMic} disabled={thinking} aria-label="التحدث بالميكروفون">{listening ? String.fromCodePoint(0x1F534) : String.fromCodePoint(0x1F3A4)}</button>
        <button type="button" onClick={() => submit(draft)} disabled={thinking || !draft.trim()} aria-label="إرسال الرد">&#x27A4;</button>
      </div>
    </>}
  </section>;
}

const SOURCE_LESSON_PARTNERS: Record<string, [string, string]> = {
  d1: ['Barista', '🧑‍🍳'], d2: ['Driver', '🚕'], d3: ['Alex', '🧑'],
  d4: ['Ticket Agent', '🎫'], d5: ['Dr. Sara', '👩‍⚕️'], d6: ['Waiter', '🍽️'],
  d7: ['Local', '🧭'], d8: ['Receptionist', '🛎️'], d9: ['Your Friend', '📱'],
};
function sourceLessonPartner(dialogue: DialogueContent): [string, string] {
  return SOURCE_LESSON_PARTNERS[dialogue.id] ?? ['Partner', '🙂'];
}

function sourceLessonWorld(dialogue: DialogueContent): RoleplaySource {
  const meta = dialogue.metadata ?? {};
  const lines = dialogue.lines;
  const turns: RoleplayTurn[] = [];
  for (let index = 0; index + 1 < lines.length; index += 2) {
    const answer = lines[index + 1];
    const keywords = (answer.english.toLowerCase().match(/[a-z]{4,}/g) ?? []).join('|');
    turns.push([
      lines[index].english, lines[index].translation ?? '',
      [[answer.english, answer.translation ?? '']],
      keywords ? [[keywords, 'Perfect!']] : [],
    ]);
  }
  const lastLine = lines.length % 2 === 1 ? lines[lines.length - 1] : undefined;
  const lessonPalette = ['#ffe7c9', '#d6f3ff', '#e3d6ff', '#ffe3f1', '#d7f3e6'];
  const lessonIndex = Math.max(0, dialogue.order - 1);
  const color = lessonPalette[lessonIndex % lessonPalette.length];
  return {
    n: sourceLessonPartner(dialogue)[0],
    e: sourceLessonPartner(dialogue)[1],
    p: 0.95,
    t: dialogue.title,
    d: 'درس تفاعلي',
    c: color,
    ms: 'أكمل الموقف: ' + dialogue.title,
    g: 'linear-gradient(' + color + ',#fff)',
    sc: [typeof meta.emoji === 'string' ? meta.emoji : '💬', '💬', '✨'],
    end: lastLine ? [lastLine.english, lastLine.translation ?? ''] : ['Great job! You completed the lesson.', 'أحسنت! أكملت الدرس.'],
    T: turns,
  };
}

function updateLessonProgress(id: string, target: number) {
  const state = readHe1();
  const old = state.lp && typeof state.lp === 'object' && !Array.isArray(state.lp) ? state.lp as Record<string, unknown> : {};
  const current = typeof old[id] === 'number' ? old[id] as number : 0;
  if (target <= current) return;
  const today = new Date().toDateString();
  const todayBase = state.td === today ? (typeof state.today === 'number' ? state.today : 0)
    : !state.td && state.last === today ? (typeof state.today === 'number' ? state.today : 0) : 0;
  const next = {
    ...state,
    lp: { ...old, [id]: target },
    xp: (typeof state.xp === 'number' ? state.xp : 0) + 10,
    today: todayBase + 10,
    td: today,
  };
  try { localStorage.setItem(getLearnerStorageKeys().state, JSON.stringify(next)); } catch { /* The lesson remains usable without persistence. */ }
}
function completeSourcePathNode(lesson: LessonContent, nodeOffset: number, percentage = 100) {
  const state = readHe1();
  const sourceIndex = typeof lesson.metadata?.sourceIndex === 'number' ? lesson.metadata.sourceIndex : Math.max(0, lesson.order - 1);
  const nodeIndex = sourceIndex * 3 + nodeOffset;
  const current = typeof state.p === 'number' ? state.p : 0;
  const stars = state.stars && typeof state.stars === 'object' && !Array.isArray(state.stars) ? state.stars as Record<string, unknown> : {};
  const earnedStars = percentage >= 100 ? 3 : percentage >= 80 ? 2 : 1;
  const nextStars = Math.max(typeof stars[String(nodeIndex)] === 'number' ? stars[String(nodeIndex)] as number : 0, earnedStars);
  try {
    localStorage.setItem(getLearnerStorageKeys().state, JSON.stringify({
      ...state,
      p: nodeIndex === current ? current + 1 : current,
      stars: { ...stars, [String(nodeIndex)]: nextStars },
    }));
  } catch { /* The completed activity remains visible for this session. */ }
}

function addLessonCoins(amount: number) {
  const state = readHe1();
  try { localStorage.setItem(getLearnerStorageKeys().state, JSON.stringify({ ...state, coins: (typeof state.coins === 'number' ? state.coins : 0) + amount })); }
  catch { /* Keep the current lesson available if storage is unavailable. */ }
}
function shuffleLessonChoices(values: string[]) {
  const items = [...values];
  for (let index = items.length - 1; index > 0; index--) {
    const target = Math.floor(Math.random() * (index + 1));
    [items[index], items[target]] = [items[target], items[index]];
  }
  return items;
}

function ImmersionLessonView({ dialogue, dialogues, onBack }: {
  dialogue: DialogueContent; dialogues: DialogueContent[]; onBack: () => void;
}) {
  const { user } = useAuth();
  type LessonView = 'detail' | 'video' | 'phrases' | 'audio' | 'chat' | 'quiz';
  const [view, setView] = useState<LessonView>('detail');
  const [lineIndex, setLineIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackDone, setPlaybackDone] = useState(false);
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizOptions, setQuizOptions] = useState<string[]>([]);
  const [quizWrong, setQuizWrong] = useState(false);
  const [quizSelected, setQuizSelected] = useState<string | null>(null);
  const [quizAnswered, setQuizAnswered] = useState(false);
  const [quizFirstTry, setQuizFirstTry] = useState(0);
  const [quizDone, setQuizDone] = useState(false);
  const [completionBusy, setCompletionBusy] = useState(false);
  const [completionError, setCompletionError] = useState('');
  const [dialogueSessionId, setDialogueSessionId] = useState<string | null>(null);
  const dialogueSessionIdRef = useRef<string | null>(null);
  const dialogueSessionStartRef = useRef<Promise<string | null> | null>(null);
  const dialogueHeartbeatRef = useRef<number | null>(null);
  const dialogueCompletionOperationRef = useRef<string | null>(null);
  const dialogueQuizEventPromisesRef = useRef<Record<number, Promise<void>>>({});
  const [, refresh] = useState(0);
  const meta = dialogue.metadata ?? {};
  const state = readHe1();
  const progressMap = state.lp && typeof state.lp === 'object' && !Array.isArray(state.lp) ? state.lp as Record<string, unknown> : {};
  const progress = typeof progressMap[dialogue.id] === 'number' ? progressMap[dialogue.id] as number : 0;
  const favoriteList = Array.isArray(state.favD) ? state.favD.filter((item): item is string => typeof item === 'string') : [];
  const favorites = favoriteList.includes(dialogue.id);
  const ratingMap = state.lr && typeof state.lr === 'object' && !Array.isArray(state.lr) ? state.lr as Record<string, unknown> : {};
  const rating = typeof ratingMap[dialogue.id] === 'number' ? ratingMap[dialogue.id] as number : 0;
  const masteryMap = state.dm && typeof state.dm === 'object' && !Array.isArray(state.dm) ? state.dm as Record<string, unknown> : {};
  const bestStars = typeof masteryMap[dialogue.id] === 'number' ? Math.max(0, Math.min(3, masteryMap[dialogue.id] as number)) : 0;
  useEffect(() => {
    if (!user?.id) return;
    void syncLearnerContentProgress(user.id, [], [{
      dialogueId: dialogue.id,
      status: progress >= 5 ? 'completed' : 'in_progress',
      bestScore: bestStars * 100 / 3,
      completionCount: progress >= 5 ? 1 : 0,
    }]).catch((error: unknown) => {
      console.error('Dialogue progress sync remains pending:', error);
    });
  }, [user?.id, dialogue.id, progress, bestStars]);
  const pausedMap = state.chp && typeof state.chp === 'object' && !Array.isArray(state.chp) ? state.chp as Record<string, unknown> : {};
  const paused = !!pausedMap['L_' + dialogue.id];
  const topicTitle = typeof meta.topic === 'string' ? meta.topic : 'محادثة تعليمية';
  const topicEmoji = typeof meta.topicEmoji === 'string' ? meta.topicEmoji : '💬';
  const topicColor = typeof meta.topicColor === 'string' ? meta.topicColor : '#6366f1';
  const topicBackground = typeof meta.topicBackground === 'string' ? meta.topicBackground : '#eef2ff';
  const [speaker, speakerEmoji] = sourceLessonPartner(dialogue);
  const userAvatar = typeof state.av === 'string' ? state.av : '🙂';
  const phrases = dialogue.lines.filter((_, index) => index % 2 === 1).slice(0, 6);
  const totalQuizQuestions = Math.floor(dialogue.lines.length / 2);
  const makeQuizOptions = (index: number) => {
    const correct = dialogue.lines[index * 2 + 1]?.english;
    if (!correct) return [];
    const distractors = dialogues.filter((item) => item.id !== dialogue.id && !roleplaySource(item))
      .flatMap((item) => item.lines.filter((_, line) => line % 2 === 1).map((line) => line.english))
      .filter((text) => text !== correct);
    const unique = [...new Set(distractors)];
    return shuffleLessonChoices([correct, ...shuffleLessonChoices(unique).slice(0, 2)]);
  };
  const ensureDialogueLearningSession = (): Promise<string | null> => {
    if (!user?.id) return Promise.resolve(null);
    if (dialogueSessionIdRef.current) return Promise.resolve(dialogueSessionIdRef.current);
    if (dialogueSessionStartRef.current) return dialogueSessionStartRef.current;
    const pending = startMeasuredLearningSession('dialogue', 'lesson:' + dialogue.id).then((id) => {
      dialogueSessionIdRef.current = id;
      setDialogueSessionId(id);
      dialogueHeartbeatRef.current = window.setInterval(() => {
        if (document.visibilityState !== 'visible') return;
        void heartbeatMeasuredLearningSession(id).catch((error: unknown) => console.error('Dialogue lesson heartbeat will retry:', error));
      }, 30000);
      return id;
    }).finally(() => { dialogueSessionStartRef.current = null; });
    dialogueSessionStartRef.current = pending;
    return pending;
  };
  useEffect(() => () => {
    if (dialogueHeartbeatRef.current !== null) window.clearInterval(dialogueHeartbeatRef.current);
    if (dialogueSessionIdRef.current) {
      void endMeasuredLearningSession(dialogueSessionIdRef.current).catch((error: unknown) => console.error('Could not close regular dialogue session:', error));
    }
  }, [dialogue.id, user?.id]);

  const beginStep = (step: number) => {
    if (progress < step) return;
    if (step !== 3 && user?.id) {
      void ensureDialogueLearningSession().catch((error: unknown) => {
        console.error('Could not start regular dialogue learning session:', error);
        setCompletionError('تعذر بدء جلسة الحوار السحابية. تحقق من الاتصال ثم أعد المحاولة.');
      });
    }
    if (step === 0) { setLineIndex(0); setPlaybackDone(false); setIsPlaying(true); setView('video'); }
    else if (step === 1) setView('phrases');
    else if (step === 2) { setLineIndex(0); setPlaybackDone(false); setIsPlaying(true); setView('audio'); }
    else if (step === 3) setView('chat');
    else {
      setQuizIndex(0); setQuizOptions(makeQuizOptions(0)); setQuizWrong(false); setQuizSelected(null);
      setQuizAnswered(false); setQuizFirstTry(0); setQuizDone(false); setView('quiz');
    }
  };
  const toggleFavorite = () => {
    const current = readHe1();
    const list = Array.isArray(current.favD) ? current.favD.filter((item): item is string => typeof item === 'string') : [];
    const next = list.includes(dialogue.id) ? list.filter((item) => item !== dialogue.id) : [...list, dialogue.id];
    try { localStorage.setItem(getLearnerStorageKeys().state, JSON.stringify({ ...current, favD: next })); } catch { /* optional */ }
    if (user?.id) {
      void setLearnerContentFavorite(user.id, 'dialogue', dialogue.id, !list.includes(dialogue.id)).catch((error: unknown) => {
        console.error('Dialogue favorite queued for retry:', error);
      });
    }
    refresh((value) => value + 1);
  };
  const setRating = (value: number) => {
    const current = readHe1();
    const ratings = current.lr && typeof current.lr === 'object' && !Array.isArray(current.lr) ? current.lr as Record<string, unknown> : {};
    try { localStorage.setItem(getLearnerStorageKeys().state, JSON.stringify({ ...current, lr: { ...ratings, [dialogue.id]: value } })); } catch { /* optional */ }
    refresh((item) => item + 1);
  };
  const completeVideoOrAudio = () => {
    updateLessonProgress(dialogue.id, view === 'video' ? 1 : 3);
    setIsPlaying(false);
    setPlaybackDone(true);
    setLineIndex(dialogue.lines.length);
  };
  const nextLine = () => {
    if (lineIndex + 1 >= dialogue.lines.length) { completeVideoOrAudio(); return; }
    setLineIndex((value) => value + 1);
    setIsPlaying(true);
  };
  const previousLine = () => {
    setLineIndex((value) => Math.max(0, Math.min(dialogue.lines.length - 1, value - 1)));
    setPlaybackDone(false);
    setIsPlaying(true);
  };
  useEffect(() => {
    if ((view !== 'video' && view !== 'audio') || !isPlaying || playbackDone) return;
    const line = dialogue.lines[lineIndex];
    if (!line) {
      updateLessonProgress(dialogue.id, view === 'video' ? 1 : 3);
      setIsPlaying(false); setPlaybackDone(true); setLineIndex(dialogue.lines.length);
      return;
    }
    let settled = false;
    let fallbackTimer: number | null = null;
    let speakTimer: number | null = null;
    let advanceTimer: number | null = null;
    const advance = () => {
      if (settled) return;
      settled = true;
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      advanceTimer = window.setTimeout(() => {
        if (lineIndex + 1 >= dialogue.lines.length) {
          updateLessonProgress(dialogue.id, view === 'video' ? 1 : 3);
          setIsPlaying(false); setPlaybackDone(true); setLineIndex(dialogue.lines.length);
        } else setLineIndex((value) => value + 1);
      }, 500);
    };
    const speechState = readHe1();
    const paceRates = [0.65, 0.8, 0.9];
    const paceIndex = typeof speechState.ps === 'number' ? Math.max(0, Math.min(2, Math.floor(speechState.ps))) : 0;
    audioService.stop();
    speakTimer = window.setTimeout(() => {
      void audioService.play({
        text: line.english,
        options: { language: 'en-US', rate: speechState.sl === true ? 0.65 : paceRates[paceIndex], pitch: lineIndex % 2 ? 1.35 : 0.8 },
      }).then(advance).catch(advance);
    }, 60);
    fallbackTimer = window.setTimeout(advance, Math.max(2500, line.english.length * 120) + 2000);
    return () => {
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      if (speakTimer !== null) window.clearTimeout(speakTimer);
      if (advanceTimer !== null) window.clearTimeout(advanceTimer);
      audioService.stop();
    };
  }, [view, isPlaying, playbackDone, lineIndex, dialogue.id, dialogue.lines]);
  useEffect(() => {
    if (!user?.id || !dialogueSessionId || (view !== 'video' && view !== 'audio')) return;
    const line = dialogue.lines[lineIndex];
    if (!line) return;
    void recordMeasuredLearningEvent(dialogueSessionId, 'dialogue_line', line.id, lineIndex)
      .catch((error: unknown) => console.error('Dialogue line evidence could not be recorded:', error));
  }, [user?.id, dialogueSessionId, view, lineIndex, dialogue.lines]);

  const answerQuiz = (answer: string) => {
    if (quizAnswered || quizDone) return;
    const correct = dialogue.lines[quizIndex * 2 + 1]?.english;
    setQuizSelected(answer);
    if (answer === correct) {
      if (user?.id) {
        dialogueQuizEventPromisesRef.current[quizIndex] = (async () => {
          const id = await ensureDialogueLearningSession();
          if (!id) throw new Error('Dialogue session is unavailable.');
          await recordMeasuredLearningEvent(id, 'dialogue_quiz_answer', 'quiz-' + quizIndex, quizIndex);
        })();
      }
      setQuizAnswered(true);
      if (!quizWrong) setQuizFirstTry((value) => value + 1);
    } else {
      setQuizWrong(true);
    }
  };
  const advanceQuiz = async () => {
    if (!quizAnswered || completionBusy) return;
    if (quizIndex + 1 >= totalQuizQuestions) {
      if (progress < 5 && user?.id) {
        setCompletionBusy(true);
        setCompletionError('');
        try {
          const eventPromise = dialogueQuizEventPromisesRef.current[quizIndex];
          if (eventPromise) await eventPromise;
          const sessionId = await ensureDialogueLearningSession();
          if (!sessionId) throw new Error('A verified dialogue session is unavailable.');
          dialogueCompletionOperationRef.current ??= crypto.randomUUID();
          await completeV51Content('dialogue', 'lesson:' + dialogue.id, sessionId, dialogueCompletionOperationRef.current);
          dialogueCompletionOperationRef.current = null;
          if (dialogueHeartbeatRef.current !== null) window.clearInterval(dialogueHeartbeatRef.current);
          dialogueHeartbeatRef.current = null;
          dialogueSessionIdRef.current = null;
          setDialogueSessionId(null);
        } catch (error) {
          console.error('Regular dialogue completion could not be verified:', error);
          setCompletionError('تعذر اعتماد الحوار الآن. واصل الجلسة ثم أعد المحاولة؛ لن تُمنح المكافأة قبل تحقق الخادم.');
          return;
        } finally {
          setCompletionBusy(false);
        }
      } else if (progress < 5) {
        // Guest mode retains the source v51 local five-coin completion reward.
        addLessonCoins(5);
      }
      updateLessonProgress(dialogue.id, 5);
      setQuizDone(true);
      return;
    }
    const nextIndex = quizIndex + 1;
    setQuizIndex(nextIndex);
    setQuizOptions(makeQuizOptions(nextIndex));
    setQuizWrong(false);
    setQuizSelected(null);
    setQuizAnswered(false);
  };

  if (view === 'chat') {
    const chatDialogue: DialogueContent = { ...dialogue, id: 'L_' + dialogue.id };
    return <ImmersionRoleplayView key={chatDialogue.id} dialogue={chatDialogue} source={sourceLessonWorld(dialogue)} onBack={() => { setView('detail'); refresh((value) => value + 1); }} />;
  }

  if (view === 'video' || view === 'audio') {
    const line = dialogue.lines[lineIndex];
    const isCharacter = lineIndex % 2 === 0;
    return <section className="v51-lesson-overlay" dir="rtl">
      <div className="v51-lesson-header">
        <button type="button" onClick={() => { setIsPlaying(false); setView('detail'); }} aria-label="إغلاق الخطوة">&#x2715;</button>
        <div><b>{dialogue.title}</b><small>{view === 'video' ? 'شاهد المشهد' : 'الدرس الصوتي'}</small></div>
      </div>
      <div className="v51-lesson-progress"><i style={{ width: (lineIndex / dialogue.lines.length * 100) + '%' }} /></div>
      {view === 'video' ? <div className="rounded-3xl p-5" style={{ background: 'linear-gradient(135deg,' + topicBackground + ',#fff)' }}>
        <div className="v51-lesson-scene">
          <div className="v51-lesson-character"><span className="v51-c3b" style={{ animation: (line && isCharacter ? 'v51-c3-bounce' : 'v51-c3-float') + ' 3s ease-in-out infinite' }}><b>{speakerEmoji}</b></span><small>{speaker}</small></div>
          <div className="v51-lesson-character"><span className="v51-c3b" style={{ animation: (line && !isCharacter ? 'v51-c3-hop' : 'v51-c3-float') + ' 3s ease-in-out infinite' }}><b>{userAvatar}</b></span><small>أنت</small></div>
        </div>
        <div className="v51-lesson-caption">
          {line ? <><b dir="ltr">{line.english}</b>{line.translation && <small>{line.translation}</small>}</> : <b>🎉 انتهى المشهد</b>}
        </div>
      </div> : <div className="v51-lesson-audio">
        <div className="v51-audio-bars">{Array.from({ length: 14 }, (_, index) => <span key={index} className="v51-audio-wave" />)}</div>
        {!line && <p>انتهى المقطع الصوتي</p>}
      </div>}
      {playbackDone ? <div className="v51-lesson-actions">
        <button type="button" onClick={() => { setIsPlaying(false); setView('detail'); }}>أحسنت، تابع &#x2713;</button>
        <button type="button" onClick={() => { setLineIndex(0); setPlaybackDone(false); setIsPlaying(true); }}>أعد المشاهدة &#x21BB;</button>
      </div> : <div className="v51-lesson-controls">
        <button type="button" disabled={lineIndex === 0} onClick={previousLine} aria-label="السطر السابق">&#x23EE;</button>
        <button type="button" onClick={() => setIsPlaying((value) => !value)} aria-label={isPlaying ? 'إيقاف مؤقت' : 'استئناف'}>{isPlaying ? String.fromCodePoint(0x23F8) : String.fromCodePoint(0x25B6)}</button>
        <button type="button" onClick={nextLine} aria-label="السطر التالي">&#x23ED;</button>
      </div>}
    </section>;
  }

  if (view === 'phrases') return <section className="space-y-4" dir="rtl">
    <button type="button" onClick={() => setView('detail')} className="text-sm font-semibold text-indigo-700">← تفاصيل الدرس</button>
    <header><h3 className="text-xl font-black">🔑 العبارات الأساسية</h3><p className="mt-1 text-sm text-slate-500">استوعب الردود التي ستحتاج إليها أثناء الحوار.</p></header>
    {phrases.map((line, index) => <article key={line.id} className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-xs text-indigo-600">عبارة {index + 1}</p><p dir="ltr" className="mt-1 text-left font-bold">{line.english}</p>
      {line.translation && <p className="mt-2 text-sm text-slate-600">{line.translation}</p>}
      <div className="mt-2"><AudioActionButton text={line.english} audio={line.audio} options={{ language: 'en', dialect: 'US' }} /></div>
    </article>)}
    <button type="button" onClick={() => { updateLessonProgress(dialogue.id, 2); setView('detail'); }} className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white">فهمت ✓</button>
  </section>;

  if (view === 'quiz') return <section className="space-y-4" dir="rtl">
    <button type="button" onClick={() => setView('detail')} className="text-sm font-semibold text-indigo-700">← تفاصيل الدرس</button>
    {quizDone ? <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-6 text-center">
      <div className="text-5xl">🎉</div><h3 className="mt-3 text-xl font-black text-emerald-900">أنهيت التمرين!</h3>
      <p className="mt-2 text-sm text-emerald-900">صحيحة من أول مرة: {quizFirstTry}/{totalQuizQuestions}</p><p className="mt-1 font-bold text-emerald-900">+5 🪙</p>
      <button type="button" onClick={() => setView('detail')} className="mt-4 w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white">إنهاء</button>
    </div> : <>
      <div className="flex items-center justify-between"><h3 className="text-xl font-black">✏️ حلّ التمرين</h3><span className="text-xs text-slate-500">{quizIndex + 1}/{totalQuizQuestions}</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500" style={{ width: ((quizIndex + 1) / totalQuizQuestions * 100) + '%' }} /></div>
      <div className="rounded-2xl bg-white p-5"><p className="text-xs text-indigo-600">اختر الرد المناسب</p><p dir="ltr" className="mt-2 text-left text-lg font-bold">{dialogue.lines[quizIndex * 2]?.english}</p><p className="mt-2 text-sm text-slate-500">{dialogue.lines[quizIndex * 2]?.translation}</p></div>
      <div className="space-y-2">{quizOptions.map((option, index) => {
        const correct = option === dialogue.lines[quizIndex * 2 + 1]?.english;
        const style = quizAnswered && correct ? 'border-emerald-400 bg-emerald-50 text-emerald-900' : quizWrong && quizSelected === option && !correct ? 'border-rose-300 bg-rose-50 text-rose-900' : 'border-slate-200 bg-white text-slate-800';
        return <button key={index} type="button" disabled={quizAnswered} onClick={() => answerQuiz(option)} className={'w-full rounded-xl border p-4 text-left text-sm font-semibold transition ' + style} dir="ltr">{option}</button>;
      })}</div>
      {quizWrong && !quizAnswered && <p className="text-sm text-rose-700">حاول مرة أخرى.</p>}
      {completionError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{completionError}</p>}
      {quizAnswered && <button type="button" disabled={completionBusy} onClick={() => void advanceQuiz()} className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white disabled:bg-slate-400">{completionBusy ? 'جارٍ التحقق من إكمال الحوار…' : quizIndex + 1 >= totalQuizQuestions ? 'إنهاء التمرين' : 'السؤال التالي ←'}</button>}
    </>}
  </section>;

  const steps = [
    ['🎬', 'شاهد الفيديو'], ['📝', 'العبارات الأساسية'], ['🎧', 'الدرس الصوتي'], ['🎤', 'تعلّم الحوار'], ['✏️', 'حلّ تمرين'],
  ];
  return <section className="space-y-4" dir="rtl">
    <button type="button" onClick={onBack} className="text-sm font-semibold text-indigo-700">← كل الموضوعات</button>
    <header className="overflow-hidden rounded-3xl p-5" style={{ background: topicBackground }}>
      <div className="flex items-center justify-between">
        <button type="button" onClick={toggleFavorite} aria-label={favorites ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'} className="rounded-full bg-white/80 px-3 py-2 text-xl">{favorites ? '⭐' : '☆'}</button>
        <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-bold">{dialogue.level}</span>
      </div>
      <div className="py-3 text-center"><div className="text-6xl">{typeof meta.emoji === 'string' ? meta.emoji : '💬'}</div>
        <h2 dir="ltr" className="mt-3 text-2xl font-black text-slate-900">{dialogue.title}</h2>
        <div className="mt-3 flex flex-wrap justify-center gap-2"><span className="rounded-full px-3 py-1 text-xs font-bold text-white" style={{ background: topicColor }}>{topicEmoji} {topicTitle}</span><span className="rounded-full bg-white/80 px-3 py-1 text-xs font-bold">{dialogue.level}</span></div>
      </div>
      <div className="rounded-2xl bg-white/80 p-3">
        <div className="flex items-center gap-3"><span className="text-3xl">{speakerEmoji}</span><div className="min-w-0 flex-1"><b className="block text-sm">تحدّث مع {speaker}</b><span className="text-xs text-slate-500">موقف حقيقي · {'⭐'.repeat(bestStars)}{'☆'.repeat(3 - bestStars)}</span></div>
          <button type="button" onClick={() => setView('chat')} className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white">{paused ? '▶ أكمل المحادثة' : '🎭 ابدأ المحادثة'}</button>
        </div>
        <p className="mt-3 text-xs leading-6 text-slate-600">في هذا الدرس ستتحدث مع {speaker} في موقف حقيقي: ستشاهد المشهد، وتتعلم العبارات، وتستمع، ثم تتدرب على الحوار وتختم بتمرين. نص الحوار مخفي عمدًا أثناء التمرين حتى تستمع وتتحدث بنفسك.</p>
      </div>
    </header>
    <div className="flex items-center justify-between"><div><h3 className="font-black">مراحل الدرس</h3><p className="text-xs text-slate-500">{progress}/5 خطوات مكتملة</p></div><span className="text-sm font-bold text-indigo-700">{Math.round(progress / 5 * 100)}%</span></div>
    <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500 transition-all" style={{ width: (progress / 5 * 100) + '%' }} /></div>
    <div className="space-y-2">{steps.map((step, index) => {
      const locked = progress < index;
      const complete = progress > index;
      return <button key={index} type="button" disabled={locked} onClick={() => beginStep(index)} className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-right disabled:opacity-45">
        <span className="text-2xl">{step[0]}</span><span className="flex-1"><b className="block">{step[1]}</b><span className="text-xs text-slate-500">{locked ? 'أكمل الخطوة السابقة أولًا' : complete ? 'مكتملة' : 'ابدأ هذه الخطوة'}</span></span>
        <span className="font-bold text-indigo-700">{locked ? '🔒' : complete ? '✓' : '←'}</span>
      </button>;
    })}</div>
    <div className="rounded-2xl bg-slate-50 p-4">
      <p className="mb-2 text-sm font-bold">قيّم هذا الدرس</p>
      <div className="flex gap-2">{[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" onClick={() => setRating(value)} className="text-2xl" aria-label={'التقييم ' + value}>{rating >= value ? '★' : '☆'}</button>)}</div>
    </div>
  </section>;
}

function DialogueView({ dialogues, vocabulary, selectedId, onSelect }: { dialogues: DialogueContent[]; vocabulary: VocabularyPackContent[]; selectedId?: string; onSelect: (id: string) => void }) {
  const { user } = useAuth();
  const [section, setSection] = useState<'lessons' | 'paused' | 'favorites' | 'review' | 'topics'>('lessons');
  const [, forceRefresh] = useState(0);
  const [topicIndex, setTopicIndex] = useState<number | null>(null);
  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    void retryLearnerContentFavorites(user.id).then(() => loadLearnerContentSnapshot(user.id)).then((remote) => {
      if (!active) return;
      const current = readHe1();
      const localProgress = current.lp && typeof current.lp === 'object' && !Array.isArray(current.lp)
        ? current.lp as Record<string, unknown> : {};
      const localMastery = current.dm && typeof current.dm === 'object' && !Array.isArray(current.dm)
        ? current.dm as Record<string, unknown> : {};
      const nextProgress = { ...localProgress };
      const nextMastery = { ...localMastery };
      for (const item of remote.dialogues) {
        if (item.status === 'completed') nextProgress[item.dialogueId] = 5;
        const remoteStars = Math.max(0, Math.min(3, Math.round((item.bestScore ?? 0) / 100 * 3)));
        if (remoteStars > 0) {
          const localStars = typeof nextMastery[item.dialogueId] === 'number' ? nextMastery[item.dialogueId] as number : 0;
          nextMastery[item.dialogueId] = Math.max(localStars, remoteStars);
        }
      }
      const next = {
        ...current,
        favD: [...new Set(remote.dialogueFavorites)],
        lp: nextProgress,
        dm: nextMastery,
      };
      try { localStorage.setItem(getLearnerStorageKeys(user.id).state, JSON.stringify(next)); }
      catch { /* Cloud state remains available on the next authenticated refresh. */ }
      forceRefresh((value) => value + 1);
    }).catch((error: unknown) => {
      console.error('Cloud dialogue state could not be loaded; local progress was preserved:', error);
    });
    return () => { active = false; };
  }, [user?.id]);
  const selected = dialogues.find((dialogue) => dialogue.id === selectedId);
  if (selected) {
    const roleplay = roleplaySource(selected);
    if (roleplay) return <ImmersionRoleplayView key={selected.id} dialogue={selected} source={roleplay} onBack={() => onSelect('')} />;
    return <ImmersionLessonView key={selected.id} dialogue={selected} dialogues={dialogues} onBack={() => onSelect('')} />;
  }
  const roleplays = dialogues.filter((dialogue) => roleplaySource(dialogue)).sort((a, b) => {
    const levelRank = (level: string) => {
      const index = ['A1', 'A2', 'B1', 'B2'].indexOf(level);
      return index < 0 ? 99 : index;
    };
    return levelRank(a.level) - levelRank(b.level);
  });
  const regular = dialogues.filter((dialogue) => !roleplaySource(dialogue));
  const orderedRegular = [...regular].sort((a, b) => a.level.localeCompare(b.level) || a.order - b.order);
  const topicGroups = new Map<number, { title: string; emoji: string; color: string; background: string; items: DialogueContent[] }>();
  regular.forEach((dialogue) => {
    const meta = dialogue.metadata ?? {};
    const index = typeof meta.topicIndex === 'number' ? meta.topicIndex : -1;
    const group = topicGroups.get(index) ?? {
      title: typeof meta.topic === 'string' ? meta.topic : 'محادثات إضافية',
      emoji: typeof meta.topicEmoji === 'string' ? meta.topicEmoji : '💬',
      color: typeof meta.topicColor === 'string' ? meta.topicColor : '#6366f1',
      background: typeof meta.topicBackground === 'string' ? meta.topicBackground : '#eef2ff',
      items: [],
    };
    group.items.push(dialogue);
    topicGroups.set(index, group);
  });
  const orderedTopics = [...topicGroups.entries()].sort((a, b) => {
    if (a[0] < 0) return 1;
    if (b[0] < 0) return -1;
    return a[0] - b[0];
  });
  const activeTopic = topicIndex === null ? undefined : topicGroups.get(topicIndex);
  const savedState = readHe1();
  const lessonProgress = savedState.lp && typeof savedState.lp === 'object' && !Array.isArray(savedState.lp)
    ? savedState.lp as Record<string, unknown> : {};
  const continueLesson = orderedRegular.find((dialogue) => {
    const value = typeof lessonProgress[dialogue.id] === 'number' ? lessonProgress[dialogue.id] as number : 0;
    return value > 0 && value < 5;
  });
  const continueProgress = continueLesson && typeof lessonProgress[continueLesson.id] === 'number' ? lessonProgress[continueLesson.id] as number : 0;
  const dailyMastery = savedState.dm && typeof savedState.dm === 'object' && !Array.isArray(savedState.dm)
    ? savedState.dm as Record<string, unknown> : {};
  const dailyDialogueCount = Object.keys(dailyMastery).length;
  const dailyStarCount = Object.values(dailyMastery).reduce<number>((total, value) => total + (typeof value === 'number' ? value : 0), 0);
  const dailyChallengeDone = savedState.imd === new Date().toDateString();
  const pausedChats = savedState.chp && typeof savedState.chp === 'object' && !Array.isArray(savedState.chp)
    ? savedState.chp as Record<string, unknown> : {};
  const earnedStars = savedState.cs && typeof savedState.cs === 'object' && !Array.isArray(savedState.cs)
    ? savedState.cs as Record<string, unknown> : {};
  const favoriteIds = Array.isArray(savedState.favD) ? savedState.favD.filter((item): item is string => typeof item === 'string') : [];
  const favoriteDialogues = orderedRegular.filter((dialogue) => favoriteIds.includes(dialogue.id));
  const pausedEntries = Object.keys(pausedChats).map((key) => {
    const lessonChat = key.startsWith('L_');
    const id = lessonChat ? key.slice(2) : key;
    const dialogue = dialogues.find((item) => item.id === id);
    return dialogue ? { key, dialogue, lessonChat } : null;
  }).filter((item): item is { key: string; dialogue: DialogueContent; lessonChat: boolean } => item !== null);
  const learnedKeys = Array.isArray(savedState.learned) ? savedState.learned.filter((item): item is string => typeof item === 'string') : [];
  const learnedWords = vocabulary.flatMap((pack) => pack.words).filter((word) => {
    const sourceKey = typeof word.metadata?.sourceKey === 'string' ? word.metadata.sourceKey : word.id;
    return learnedKeys.includes(sourceKey);
  });
  const deletePaused = (key: string) => {
    const current = readHe1();
    const paused = current.chp && typeof current.chp === 'object' && !Array.isArray(current.chp)
      ? { ...(current.chp as Record<string, unknown>) } : {};
    delete paused[key];
    try { localStorage.setItem(getLearnerStorageKeys().state, JSON.stringify({ ...current, chp: paused })); } catch { /* current screen remains usable */ }
    forceRefresh((value) => value + 1);
  };
  return <section className="space-y-4" dir="rtl">
    <div className="grid grid-cols-4 gap-1 rounded-2xl bg-slate-100 p-1">
      <button type="button" onClick={() => setSection('lessons')} className={section === 'lessons' ? 'rounded-xl bg-white px-1 py-3 text-xs font-bold text-indigo-700 shadow-sm' : 'rounded-xl px-1 py-3 text-xs font-semibold text-slate-600'}>الدروس</button>
      <button type="button" onClick={() => setSection('paused')} className={section === 'paused' ? 'rounded-xl bg-white px-1 py-3 text-xs font-bold text-indigo-700 shadow-sm' : 'rounded-xl px-1 py-3 text-xs font-semibold text-slate-600'}>المؤجلة{pausedEntries.length ? ' (' + pausedEntries.length + ')' : ''}</button>
      <button type="button" onClick={() => setSection('favorites')} className={section === 'favorites' ? 'rounded-xl bg-white px-1 py-3 text-xs font-bold text-indigo-700 shadow-sm' : 'rounded-xl px-1 py-3 text-xs font-semibold text-slate-600'}>المفضلة</button>
      <button type="button" onClick={() => setSection('review')} className={section === 'review' ? 'rounded-xl bg-white px-1 py-3 text-xs font-bold text-indigo-700 shadow-sm' : 'rounded-xl px-1 py-3 text-xs font-semibold text-slate-600'}>مراجعة</button>
    </div>
    {section === 'lessons' ? <>
      <header><h3 className="text-lg font-black text-slate-900">🌌 عوالم الانغماس</h3><p className="text-sm leading-6 text-slate-500">عِش مغامرة حقيقية: أكمل المهمة، اكسب ثقة الشخصية، واجمع النجوم ⭐⭐⭐</p></header>
      <div className="space-y-2">{roleplays.map((dialogue) => {
        const source = roleplaySource(dialogue);
        const stars = typeof earnedStars[dialogue.id] === 'number' ? Math.max(0, Math.min(3, earnedStars[dialogue.id] as number)) : 0;
        const description = source?.d.replace(/ · \d+ أسئلة/, '') ?? dialogue.level;
        return <button key={dialogue.id} type="button" onClick={() => onSelect(dialogue.id)} className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 p-4 text-right" style={{ background: source?.c ?? '#f1eafe', color: '#222' }}>
          <span className="text-4xl">{source?.e ?? '🌌'}</span>
          <span className="min-w-0 flex-1"><b dir="ltr" className="block truncate text-left text-base">{source?.t ?? dialogue.title}</b><small className="block text-right">{description}</small></span>
          <span className="shrink-0 text-sm">{pausedChats[dialogue.id] ? '⏸ ' : ''}{stars ? '⭐'.repeat(stars) : '▶'}</span>
        </button>;
      })}</div>
      <section className="space-y-2 rounded-2xl border border-pink-100 p-4" style={{ background: 'linear-gradient(135deg,#ffd9ee,#e3d6ff)', color: '#222' }}>
        <h3 className="font-black">🎭 تحدّي الانغماس اليومي</h3>
        <p className="text-xs leading-6">{dailyChallengeDone ? '✅ أنجزته اليوم! عُد غدًا لتحدٍّ جديد.' : 'العب حوارًا تفاعليًا واحدًا واربح +10 🪙 إضافية.'}</p>
        <div className="h-2 overflow-hidden rounded-full bg-white/70"><div className="h-full rounded-full bg-pink-500" style={{ width: Math.min(100, dailyDialogueCount / Math.max(1, regular.length) * 100) + '%' }} /></div>
        <p className="text-xs">{dailyDialogueCount}/{regular.length} حوارًا · ⭐ {dailyStarCount}/{regular.length * 3}</p>
      </section>
      {continueLesson ? <section className="space-y-2">
        <h3 className="font-black text-slate-900">▶ تابع من حيث توقفت</h3>
        <button type="button" onClick={() => onSelect(continueLesson.id)} className="flex w-full items-center gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-right">
          <span className="text-3xl">{typeof continueLesson.metadata?.emoji === 'string' ? continueLesson.metadata.emoji : '💬'}</span>
          <span className="min-w-0 flex-1"><b className="block text-slate-900">{continueLesson.title}</b><span className="text-xs text-slate-600">{continueLesson.level} · {continueProgress}/5 خطوات</span></span>
          <span className="font-bold text-indigo-700">متابعة ←</span>
        </button>
      </section> : null}
      {orderedTopics.map(([index, group]) => {
        const previews = [...group.items].sort((a, b) => a.level.localeCompare(b.level) || a.lines.length - b.lines.length).slice(0, 3);
        return <section key={index} className="space-y-3">
          <div className="flex items-center justify-between"><h3 className="font-black text-slate-900">{group.title}</h3><button type="button" onClick={() => { setTopicIndex(index); setSection('topics'); }} className="text-xs font-bold text-indigo-700">المزيد ‹</button></div>
          <div className="grid gap-2 sm:grid-cols-2">{previews.map((dialogue) => {
            const value = typeof lessonProgress[dialogue.id] === 'number' ? lessonProgress[dialogue.id] as number : 0;
            return <button key={dialogue.id} type="button" onClick={() => onSelect(dialogue.id)} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-right">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-2xl" style={{ background: group.background }}>{typeof dialogue.metadata?.emoji === 'string' ? dialogue.metadata.emoji : group.emoji}</span>
              <span className="min-w-0 flex-1"><b className="block truncate text-sm text-slate-900">{dialogue.title}</b><span className="text-xs text-slate-500">{dialogue.level} · {value}/5</span></span>
            </button>;
          })}</div>
        </section>;
      })}
      <button type="button" onClick={() => { setTopicIndex(null); setSection('topics'); }} className="w-full rounded-xl bg-slate-100 px-4 py-3 text-sm font-bold text-indigo-700">كل الموضوعات ←</button>
    </> : section === 'paused' ? <>
      <h3 className="font-black text-slate-900">⏸ محادثاتك المؤجلة</h3>
      {pausedEntries.length ? <div className="space-y-3">{pausedEntries.map((entry) => {
        const saved = pausedChats[entry.key] && typeof pausedChats[entry.key] === 'object' ? pausedChats[entry.key] as Record<string, unknown> : {};
        const roleplay = entry.lessonChat ? sourceLessonWorld(entry.dialogue) : roleplaySource(entry.dialogue);
        const question = typeof saved.i === 'number' ? saved.i + 1 : 1;
        const trust = typeof saved.tr === 'number' ? saved.tr : 0;
        return <article key={entry.key} className="rounded-2xl border border-slate-200 p-4" style={{ background: roleplay?.c ?? '#eef2ff' }}>
          <div className="flex items-center gap-3"><span className="text-3xl">{roleplay?.e ?? '💬'}</span><div className="min-w-0 flex-1"><b className="block truncate">{entry.lessonChat ? entry.dialogue.title : roleplay?.t ?? entry.dialogue.title}</b><small>توقفت عند سؤال {question} · ❤️ {trust}%</small></div></div>
          <div className="mt-3 flex gap-2"><button type="button" onClick={() => onSelect(entry.dialogue.id)} className="flex-1 rounded-xl bg-indigo-600 px-3 py-2 text-sm font-bold text-white">▶ أكمل المحادثة</button><button type="button" onClick={() => deletePaused(entry.key)} aria-label="حذف المحادثة المؤجلة" className="rounded-xl bg-white px-3 py-2">🗑️</button></div>
        </article>;
      })}</div> : <EmptyState title="لا توجد محادثات مؤجلة" description="اضغط «إيقاف مؤقت» داخل أي محادثة لتجدها هنا." />}
    </> : section === 'favorites' ? <>
      <h3 className="font-black text-slate-900">⭐ دروسك المفضلة</h3>
      {favoriteDialogues.length ? <div className="grid gap-3 sm:grid-cols-2">{favoriteDialogues.map((dialogue) => <button key={dialogue.id} type="button" onClick={() => onSelect(dialogue.id)} className="rounded-2xl border border-slate-200 bg-white p-4 text-right"><p className="text-xs text-indigo-600">{dialogue.level} · {typeof dialogue.metadata?.topic === 'string' ? dialogue.metadata.topic : 'حوار'}</p><b className="mt-1 block">{dialogue.title}</b></button>)}</div> : <EmptyState title="لا توجد دروس مفضلة" description="احفظ درسًا باستخدام النجمة في صفحة تفاصيله." />}
    </> : section === 'review' ? <>
      <h3 className="font-black text-slate-900">🧠 الكلمات التي تعلمتها</h3>
      {learnedWords.length ? <div className="grid gap-2 sm:grid-cols-2">{learnedWords.map((word) => <article key={word.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3">
        <span className="text-3xl">{word.emoji ?? '💬'}</span><div className="min-w-0 flex-1"><b dir="ltr" className="block text-left">{word.english}</b><span className="text-sm text-slate-600">{word.translation}</span></div><AudioActionButton text={word.english} options={{ language: 'en', dialect: 'US' }} />
      </article>)}</div> : <EmptyState title="لا توجد كلمات للمراجعة بعد" description="أكمل الدروس وتعلم كلمات جديدة لتظهر هنا." />}
    </> : <>
      {topicIndex === null ? <>
        <div className="flex items-center justify-between"><h3 className="font-black text-slate-900">الموضوعات</h3><button type="button" onClick={() => setSection('lessons')} className="text-sm font-semibold text-indigo-700">← الدروس</button></div>
        <div className="grid gap-3 sm:grid-cols-2">{orderedTopics.map(([index, group]) => <button key={index} type="button" onClick={() => setTopicIndex(index)} className="flex items-center gap-4 rounded-2xl border border-slate-200 p-4 text-right transition hover:border-indigo-300" style={{ background: group.background }}>
          <span className="text-3xl">{group.emoji}</span><span className="min-w-0 flex-1"><b className="block text-slate-900">{group.title}</b><span className="mt-1 block text-xs text-slate-600">{group.items.length} حوارًا</span></span><span style={{ color: group.color }}>←</span>
        </button>)}</div>
      </> : <>
        <button type="button" onClick={() => setTopicIndex(null)} className="text-sm font-semibold text-indigo-700">← كل الموضوعات</button>
        <header className="flex items-center gap-3 rounded-2xl p-4" style={{ background: activeTopic?.background ?? '#eef2ff' }}>
          <span className="text-3xl">{activeTopic?.emoji}</span><div><h3 className="font-black text-slate-900">{activeTopic?.title ?? 'الموضوع'}</h3><p className="text-xs text-slate-600">{activeTopic?.items.length ?? 0} حوارًا</p></div>
        </header>
        <div className="grid gap-3 sm:grid-cols-2">{[...(activeTopic?.items ?? [])].sort((a, b) => a.level.localeCompare(b.level) || a.lines.length - b.lines.length).map((dialogue) => <button key={dialogue.id} type="button" onClick={() => onSelect(dialogue.id)} className="rounded-2xl border border-slate-200 bg-white p-5 text-right transition hover:border-indigo-300">
          <p className="text-xs text-indigo-600">{dialogue.level} · {dialogue.lines.length} جمل</p><h3 className="mt-2 font-bold">{dialogue.title}</h3>
        </button>)}</div>
      </>}
    </>}
  </section>;
}

function ListeningView({ stories, dialogues }: { stories: StoryContent[]; dialogues: DialogueContent[] }) {
  const storyItems = stories.flatMap((story) => story.pages.map((page) => ({ id: story.id + '-' + page.id, label: story.title, text: page.text, audio: page.audio })));
  const dialogueItems = dialogues.flatMap((dialogue) => dialogue.lines.map((line) => ({ id: dialogue.id + '-' + line.id, label: dialogue.title, text: line.english, audio: line.audio })));
  const items = [...storyItems, ...dialogueItems];
  return <section className="space-y-3" dir="rtl">
    <p className="text-sm leading-6 text-slate-500">استمع إلى المقاطع الصوتية المرتبطة بالمحتوى. عند عدم وجود ملف صوتي، يستخدم التطبيق نطق المتصفح المتاح، ولا يفترض وجود ملف صوتي أصلي.</p>
    {items.length ? items.map((item) => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="min-w-0 flex-1"><p className="text-xs text-indigo-600">{item.label}</p><p dir="ltr" className="mt-1 text-left text-sm text-slate-800">{item.text}</p></div>
      <AudioActionButton text={item.text} audio={item.audio} options={{ language: 'en', dialect: 'US' }} />
    </article>) : <EmptyState title="لا توجد مقاطع للاستماع" description="لا يحتوي سجل المحتوى الحالي على نصوص قصص أو حوارات قابلة للتشغيل." />}
  </section>;
}

export function FeatureWorkspace({ route, params, registry, lessonProgress, onNavigate }: FeatureWorkspaceProps) {
  const [profile, setProfile] = useState(() => readJson(PROFILE_KEY(), { displayName: '', dailyGoal: '15' }));
  const [settings, setSettings] = useState(() => readJson(SETTINGS_KEY(), { fontScale: 'normal', reduceMotion: false, showTranslations: true, playbackRate: 1, volume: 1 }));
  const stories = registry.stories.filter((item): item is StoryContent => item.type === 'story');
  const dialogues = registry.dialogues.filter((item): item is DialogueContent => item.type === 'dialogue');
  const vocabulary = registry.vocabulary.filter((item): item is VocabularyPackContent => item.type === 'vocabulary-pack');
  const achievements = registry.vocabulary.find((item) => item.id === 'v51-achievements');


  const titles: Record<FeatureRoute, [string, string, string]> = {
    vocabulary: ['المفردات', 'قاموس المفردات', 'تصفح كلمات v51 وابحث عنها واحفظ الكلمات المهمة.'],
    stories: ['القراءة', 'القصص التعليمية', 'اقرأ القصص الأصلية مع الترجمات المرتبطة بها.'],
    dialogues: ['المحادثة', 'الحوارات', 'تصفح الحوارات والجمل كما وردت في المحتوى المستخرج.'],
    speaking: ['التحدث', 'ممارسة التحدث', 'تتطلب هذه الميزة محرك الصوت والتعرف على الكلام متعدد المنصات.'],
    listening: ['الاستماع', 'تدريبات الاستماع', 'سيتم ربط تشغيل الصوت واختبارات الاستماع في مرحلة نظام الصوت.'],
    pronunciation: ['النطق', 'تدريب النطق', 'يتطلب تقييم النطق الوصول إلى الميكروفون ومزود تعرف مناسب.'],
    review: ['المراجعة', 'كلماتك المفضلة', 'راجع الكلمات التي حفظتها من قاموس المفردات.'],
    practice: ['التدريب', 'تدريب المفردات', 'اختبر تذكرك للكلمات المحفوظة من المحتوى الأصلي.'],
    progress: ['التقدم', 'إحصائيات التعلم', 'ملخص الدروس التي أكملتها على هذا الجهاز.'],
    achievements: ['الإنجازات', 'إنجازات Lingivo', 'العناصر المستخرجة من ملف v51 الأصلي.'],
    rewards: ['المكافآت', 'المكافآت والخبرة', 'عرض قواعد المكافآت المتاحة في بيانات المصدر دون اختلاق أرصدة.'],
    profile: ['حسابي', 'الملف الشخصي', 'إعداد اسم العرض والهدف اليومي محليًا على هذا الجهاز.'],
    settings: ['التفضيلات', 'الإعدادات', 'تفضيلات واجهة التطبيق المحلية.'],
    premium: ['Lingivo Plus', 'المحتوى المميز', 'حالة الاشتراك والدفع ستُربط بعد إعداد الخدمة الخلفية.'],
  };
  const scopedLesson = params.lessonId ? registry.lessons.find((lesson) => lesson.id === params.lessonId) : undefined;
  const unitPractice = route === 'practice' && params.sourceMode === 'practice' && !!scopedLesson;
  const unitReview = route === 'review' && params.sourceMode === 'review' && !!scopedLesson;
  const [defaultEyebrow, defaultTitle, defaultDescription] = titles[route];
  const eyebrow = unitPractice ? 'التدريب' : unitReview ? 'المراجعة' : defaultEyebrow;
  const title = unitPractice ? 'تدريب الدرس' : unitReview ? 'مراجعة كلمات الدرس' : defaultTitle;
  const description = unitPractice ? 'تدرب على أسئلة الدرس كما وردت في محتوى v51.' : unitReview ? 'راجع مفردات هذا الدرس باستخدام المراجعة المتباعدة.' : defaultDescription;
  const back = () => onNavigate('home');

  return <div className="space-y-5">
    <PageHeading eyebrow={eyebrow} title={title} description={description} onBack={back} />
    {route === 'vocabulary' && <VocabularyView packs={vocabulary} />}
    {route === 'review' && (unitReview && scopedLesson ? <PracticeView packs={vocabulary} words={scopedLesson.steps.flatMap((step) => step.type === 'vocabulary' ? step.items as WordItem[] : [])} title="مراجعة كلمات الدرس" boundedSession onComplete={() => { completeSourcePathNode(scopedLesson, 2); back(); }} /> : <VocabularyView packs={vocabulary} favoritesOnly />)}
    {route === 'stories' && <StoryView stories={stories} selectedId={params.storyId} onSelect={(id) => onNavigate('stories', id ? { storyId: id } : {})} onPremium={() => onNavigate('premium')} />}
    {route === 'dialogues' && <DialogueView dialogues={dialogues} vocabulary={vocabulary} selectedId={params.dialogueId} onSelect={(id) => onNavigate('dialogues', id ? { dialogueId: id } : {})} />}
    {route === 'listening' && <ListeningView stories={stories} dialogues={dialogues} />}
    {(route === 'speaking' || route === 'pronunciation') && <SpeechPracticePanel />}
    {route === 'practice' && (unitPractice && scopedLesson ? <SourceLessonPracticeView lesson={scopedLesson} onBack={back} onComplete={(percentage) => completeSourcePathNode(scopedLesson, 1, percentage)} /> : <PracticeView packs={vocabulary} />)}
    {route === 'progress' && <ProgressView registry={registry} lessonProgress={lessonProgress} />}
    {route === 'achievements' && <AchievementsView data={achievements} registry={registry} lessonProgress={lessonProgress} />}
    {route === 'rewards' && <RewardsView />}
    {route === 'profile' && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5" dir="rtl">
      <label className="block text-sm font-semibold">اسم العرض<input value={profile.displayName} onChange={(event) => setProfile((p) => ({ ...p, displayName: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3" placeholder="اكتب اسمك" /></label>
      <label className="block text-sm font-semibold">هدف التعلم اليومي<select value={profile.dailyGoal} onChange={(event) => setProfile((p) => ({ ...p, dailyGoal: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3"><option value="5">5 دقائق</option><option value="10">10 دقائق</option><option value="15">15 دقيقة</option><option value="20">20 دقيقة</option><option value="30">30 دقيقة</option></select></label>
      <button type="button" onClick={() => { try { localStorage.setItem(PROFILE_KEY(), JSON.stringify(profile)); } catch { /* local preference */ } }} className="rounded-xl bg-indigo-600 px-5 py-3 font-bold text-white">حفظ الملف الشخصي</button>
      <p className="text-xs text-slate-500">هذه بيانات محلية وليست حسابًا سحابيًا. تسجيل الدخول والمزامنة ضمن المرحلة الثامنة.</p>
    </section>}
    {route === 'settings' && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5" dir="rtl">
      <label className="block text-sm font-semibold">حجم النص<select value={settings.fontScale} onChange={(event) => setSettings((p) => ({ ...p, fontScale: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3"><option value="small">صغير</option><option value="normal">متوسط</option><option value="large">كبير</option></select></label>
      <label className="block border-t border-slate-100 pt-4 text-sm font-semibold">سرعة النطق: {Number(settings.playbackRate).toFixed(1)}×<input type="range" min="0.5" max="1.5" step="0.1" value={settings.playbackRate} onChange={(event) => { const value = Number(event.target.value); setSettings((p) => ({ ...p, playbackRate: value })); audioService.setRate(value); }} className="mt-3 w-full" /></label>
      <label className="block border-t border-slate-100 pt-4 text-sm font-semibold">مستوى الصوت: {Math.round(Number(settings.volume) * 100)}%<input type="range" min="0" max="1" step="0.05" value={settings.volume} onChange={(event) => { const value = Number(event.target.value); setSettings((p) => ({ ...p, volume: value })); audioService.setVolume(value); }} className="mt-3 w-full" /></label>
      <label className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm"><span>إظهار الترجمات</span><input type="checkbox" checked={settings.showTranslations} onChange={(event) => setSettings((p) => ({ ...p, showTranslations: event.target.checked }))} /></label>
      <label className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm"><span>تقليل الحركة</span><input type="checkbox" checked={settings.reduceMotion} onChange={(event) => setSettings((p) => ({ ...p, reduceMotion: event.target.checked }))} /></label>
      <button type="button" onClick={() => { try { localStorage.setItem(SETTINGS_KEY(), JSON.stringify(settings)); } catch { /* local preference */ } }} className="rounded-xl bg-indigo-600 px-5 py-3 font-bold text-white">حفظ التفضيلات</button>
    </section>}
    {route === 'premium' && <EmptyState title="خدمة الاشتراك غير مهيأة" description="لا يوجد مزود دفع أو حالة اشتراك موثقة في المشروع حتى الآن." />}
  </div>;
}

type VocabularyReviewRecord = { repetitions: number; intervalDays: number; nextReviewAt: number; easeFactor: number; learningActive: boolean; learningStep: 0 | 1; previousIntervalDays: number; lapseCount: number };
const VOCABULARY_REVIEW_KEY = () => getLearnerStorageKeys().review;
const VOCABULARY_REVIEW_V51_KEY = (userId?: string) => (userId ? getLearnerStorageKeys(userId).review : VOCABULARY_REVIEW_KEY()) + '.v51';

function readVocabularyReviews(): Record<string, VocabularyReviewRecord> {
  try {
    const raw: unknown = JSON.parse(readScopedValue(localStorage, VOCABULARY_REVIEW_V51_KEY(), getLearnerStorageKeys().state.endsWith('.guest') ? 'lingivo.vocabulary-review.v51' : undefined) ?? '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).flatMap(([id, value]) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
      const item = value as Record<string, unknown>;
      if (typeof item.repetitions !== 'number' || typeof item.intervalDays !== 'number' || typeof item.nextReviewAt !== 'number') return [];
      return [[id, { repetitions: item.repetitions, intervalDays: item.intervalDays, nextReviewAt: item.nextReviewAt, easeFactor: typeof item.easeFactor === 'number' ? item.easeFactor : 2.5, learningActive: item.learningActive === true, learningStep: item.learningStep === 1 ? 1 : 0, previousIntervalDays: typeof item.previousIntervalDays === 'number' ? item.previousIntervalDays : 0, lapseCount: typeof item.lapseCount === 'number' ? item.lapseCount : 0 }]];
    }));
  } catch { return {}; }
}
function fromRemoteReview(row: VocabularyReviewState): VocabularyReviewRecord {
  return { repetitions: row.repetitions, intervalDays: Number(row.interval_days), nextReviewAt: Date.parse(row.next_review_at), easeFactor: row.ease_factor ?? 2.5, learningActive: row.learning_active, learningStep: row.learning_step, previousIntervalDays: Number(row.previous_interval_days), lapseCount: row.lapse_count };
}
function guestReview(previous: VocabularyReviewRecord | undefined, grade: V51ReviewGrade, now: number): VocabularyReviewRecord {
  const r = previous ?? { repetitions: 0, intervalDays: 0, nextReviewAt: now, easeFactor: 2.5, learningActive: true, learningStep: 0 as const, previousIntervalDays: 0, lapseCount: 0 };
  let { repetitions, intervalDays, easeFactor, learningActive, learningStep, previousIntervalDays, lapseCount } = r;
  let due = now;
  if (!previous) {
    if (grade < 2) due += 60000;
    else if (grade === 2) { learningStep = 1; due += 600000; }
    else { intervalDays = 4; repetitions = 1; learningActive = false; due += 4 * 86400000; }
  } else if (learningActive) {
    if (grade === 0) { learningStep = 0; due += 60000; }
    else if (grade === 1) due += learningStep === 0 ? 60000 : 600000;
    else if (grade === 2 && learningStep === 0) { learningStep = 1; due += 600000; }
    else { intervalDays = Math.max(previousIntervalDays > 0 ? 2 : 4, Math.round(previousIntervalDays * (grade === 3 ? 0.6 : 0.4))); repetitions++; learningActive = false; learningStep = 0; due += intervalDays * 86400000; }
  } else if (grade === 0) { lapseCount++; easeFactor = Math.max(1.3, easeFactor - 0.2); previousIntervalDays = intervalDays; learningActive = true; learningStep = 0; due += 60000; }
  else if (grade === 1) { easeFactor = Math.max(1.3, easeFactor - 0.15); intervalDays = Math.max(intervalDays + 1, Math.round(intervalDays * 1.2)); repetitions++; due += intervalDays * 86400000; }
  else if (grade === 2) { intervalDays = Math.max(intervalDays + 1, Math.round(intervalDays * easeFactor)); repetitions++; due += intervalDays * 86400000; }
  else { easeFactor += 0.15; intervalDays = Math.max(intervalDays + 2, Math.round(intervalDays * easeFactor * 1.3)); repetitions++; due += intervalDays * 86400000; }
  return { repetitions, intervalDays, nextReviewAt: due, easeFactor, learningActive, learningStep, previousIntervalDays, lapseCount };
}

function PracticeView({ packs, words: scopedWords, title = 'مراجعة متباعدة', boundedSession = false, onComplete }: { packs: VocabularyPackContent[]; words?: WordItem[]; title?: string; boundedSession?: boolean; onComplete?: () => void }) {
  const { user } = useAuth();
  const userId = user?.id;
  const words = useMemo(() => scopedWords ?? packs.flatMap((pack) => pack.words), [packs, scopedWords]);
  const [reviews, setReviews] = useState<Record<string, VocabularyReviewRecord>>({});
  const [ready, setReady] = useState(false);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [sessionReviewed, setSessionReviewed] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [pendingGrade, setPendingGrade] = useState<V51ReviewGrade | null>(null);
  const wordIdsKey = words.map((word) => word.id).join('\\u0000');
  const wordIds = useMemo(() => wordIdsKey ? wordIdsKey.split('\\u0000') : [], [wordIdsKey]);
  const now = Date.now();
  useEffect(() => {
    if (!userId || !words.length || finished) return;
    let active = true;
    let sessionId: string | undefined;
    let heartbeatTimer: number | undefined;
    void startMeasuredLearningSession('review', 'v51-vocabulary-review').then((id) => {
      if (!active) {
        void endMeasuredLearningSession(id).catch((cause: unknown) => console.error('Could not close inactive review session:', cause));
        return;
      }
      sessionId = id;
      heartbeatTimer = window.setInterval(() => {
        if (document.visibilityState !== 'visible') return;
        void heartbeatMeasuredLearningSession(id).catch((cause: unknown) => console.error('Review session heartbeat will retry:', cause));
      }, 30000);
    }).catch((cause: unknown) => {
      console.error('Server-measured review time is unavailable:', cause);
    });
    return () => {
      active = false;
      if (heartbeatTimer !== undefined) window.clearInterval(heartbeatTimer);
      if (sessionId) void endMeasuredLearningSession(sessionId).catch((cause: unknown) => console.error('Could not close review session:', cause));
    };
  }, [userId, wordIdsKey, finished]);

  useEffect(() => {
    let active = true;
    setReady(false); setError('');
    if (!userId) { setReviews(readVocabularyReviews()); setReady(true); return () => { active = false; }; }
    void loadVocabularyReviewStates(wordIds, 'v51').then((rows) => {
      if (active) { setReviews(Object.fromEntries(rows.map((row) => [row.word_id, fromRemoteReview(row)]))); setReady(true); }
    }).catch((cause: unknown) => {
      if (active) { setError(cause instanceof Error ? cause.message : 'تعذر تحميل سجل المراجعة.'); setReady(true); }
    });
    return () => { active = false; };
  }, [userId, wordIds]);

  const dueWords = useMemo(() => words.filter((word) => !reviews[word.id] || reviews[word.id].nextReviewAt <= now), [words, reviews, now]);
  const orderedWords = useMemo(() => [...dueWords, ...words.filter((word) => reviews[word.id] && reviews[word.id].nextReviewAt > now).sort((a, b) => reviews[a.id].nextReviewAt - reviews[b.id].nextReviewAt)], [words, dueWords, reviews, now]);

  if (!words.length) return <EmptyState title="لا توجد كلمات للتدريب" description="أضف محتوى مفردات صالحًا إلى سجل المحتوى." />;
  if (!ready) return <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center" dir="rtl">جارٍ تحميل سجل المراجعة…</div>;
  if (userId && error) return <section className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-800" dir="rtl"><b>تعذر تحميل سجل المراجعة السحابي.</b><p className="mt-2">{error}</p><button type="button" onClick={() => { setReady(false); setError(''); void loadVocabularyReviewStates(wordIds, 'v51').then((rows) => { setReviews(Object.fromEntries(rows.map((row) => [row.word_id, fromRemoteReview(row)]))); setReady(true); }).catch((cause: unknown) => { setError(cause instanceof Error ? cause.message : 'تعذر تحميل سجل المراجعة.'); setReady(true); }); }} className="mt-3 rounded-xl bg-rose-700 px-4 py-2 font-bold text-white">إعادة المحاولة</button></section>;
  if (!orderedWords.length) return <EmptyState title="لا توجد كلمات للتدريب" description="لم يتم العثور على كلمات في هذا النطاق." />;
  const activeIndex = index % orderedWords.length;
  const word = orderedWords[activeIndex];

  const saveAssessment = async (grade: V51ReviewGrade) => {
    if (saving) return;
    setSaving(true); setError('');
    try {
      let next: VocabularyReviewRecord;
      if (userId) {
        const pendingKey = 'lingivo.review-pending.v1:' + userId + ':' + word.id;
        let pending: { grade: V51ReviewGrade; operationId: string } | null = null;
        try { const raw = localStorage.getItem(pendingKey); pending = raw ? JSON.parse(raw) as { grade: V51ReviewGrade; operationId: string } : null; }
        catch { throw new Error('تعذر قراءة عملية المراجعة المعلّقة.'); }
        if (pending && pending.grade !== grade) throw new Error('أعد إرسال التقييم السابق نفسه قبل اختيار تقييم مختلف.');
        if (!pending) {
          if (!globalThis.crypto?.randomUUID) throw new Error('تعذر إنشاء معرّف آمن لعملية المراجعة.');
          pending = { grade, operationId: globalThis.crypto.randomUUID() };
          try { localStorage.setItem(pendingKey, JSON.stringify(pending)); } catch { throw new Error('تعذر حفظ معرّف إعادة المحاولة.'); }
        }
        const result = await applyVocabularyReview(word.id, 'v51', grade, pending.operationId);
        if (!result) throw new Error('خدمة قاعدة البيانات غير مهيأة؛ لم يتم حفظ التقييم.');
        next = fromRemoteReview(result);
        // The same operation ID makes activity recording safe to retry if the
        // review was committed but the Edge Function response was interrupted.
        await recordVocabularyReviewActivity(word.id, pending.operationId);
        localStorage.removeItem(pendingKey);
      } else {
        next = guestReview(reviews[word.id], grade, Date.now());
        const updated = { ...reviews, [word.id]: next };
        localStorage.setItem(VOCABULARY_REVIEW_V51_KEY(), JSON.stringify(updated));
        setReviews(updated);
      }
      if (userId) setReviews((previous) => ({ ...previous, [word.id]: next }));
      const reviewed = [...new Set([...sessionReviewed, word.id])];
      setSessionReviewed(reviewed);
      if (boundedSession && reviewed.length >= new Set(words.map((item) => item.id)).size) setFinished(true);
      setIndex((value) => value % orderedWords.length); setRevealed(false); setPendingGrade(null);
    } catch (cause) {
      setPendingGrade((current) => current ?? grade); setError(cause instanceof Error ? cause.message : 'تعذر حفظ التقييم. أعد المحاولة.');
    } finally { setSaving(false); }
  };

  if (finished) return <section className="space-y-4 rounded-3xl border border-emerald-200 bg-white p-6 text-center" dir="rtl"><div className="text-4xl">✅</div><h3 className="text-xl font-black">اكتملت مراجعة كلمات الدرس</h3><p className="text-sm text-slate-600">راجعت {sessionReviewed.length} كلمة من محتوى هذا الدرس.</p><button type="button" onClick={onComplete} className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white">إنهاء المراجعة والعودة للمسار</button></section>;
  return <section className="space-y-4" dir="rtl">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-black text-slate-900">🧠 {title}</h3><p className="text-xs text-slate-500">{userId ? 'تُحفظ التقييمات في حسابك عبر قاعدة البيانات.' : 'تُحفظ المراجعة محليًا على هذا الجهاز.'}</p></div><span className="rounded-full bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700">{dueWords.length} بطاقة مستحقة</span></div>
    <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center"><p className="text-xs text-slate-400">بطاقة {activeIndex + 1} من {orderedWords.length} · {word.id}</p><p dir="ltr" className="mt-6 text-3xl font-black text-slate-900">{word.english}</p>{revealed ? <p className="mt-4 text-xl font-semibold text-indigo-700">{word.translation || 'لا توجد ترجمة في المصدر'}</p> : <p className="mt-4 text-sm text-slate-400">حاول تذكر المعنى قبل إظهاره</p>}<button type="button" disabled={saving} onClick={() => setRevealed((value) => !value)} className="mt-7 rounded-xl bg-indigo-600 px-5 py-3 font-bold text-white disabled:opacity-50">{revealed ? 'إخفاء الإجابة' : 'إظهار الإجابة'}</button></div>
    {revealed && <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{([[0,'نسيت','border-rose-200 bg-rose-50 text-rose-900'],[1,'صعبة','border-amber-200 bg-amber-50 text-amber-900'],[2,'جيدة','border-emerald-200 bg-emerald-50 text-emerald-900'],[3,'سهلة','border-indigo-200 bg-indigo-50 text-indigo-900']] as const).map(([grade,label,style]) => <button key={grade} type="button" disabled={saving || (pendingGrade !== null && pendingGrade !== grade)} onClick={() => void saveAssessment(grade)} className={'rounded-xl border px-3 py-3 font-bold disabled:opacity-50 ' + style}>{saving && pendingGrade === grade ? 'جارٍ الحفظ…' : label}</button>)}</div>}
    {pendingGrade !== null && error && <button type="button" disabled={saving} onClick={() => void saveAssessment(pendingGrade)} className="w-full rounded-xl bg-rose-700 px-4 py-3 font-bold text-white">إعادة إرسال التقييم نفسه</button>}
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {!revealed && <button type="button" disabled={saving} onClick={() => { setIndex((value) => (value + 1) % orderedWords.length); setRevealed(false); }} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-bold text-slate-700">تخطّي البطاقة</button>}
    <p className="text-xs leading-6 text-slate-500">تقييمات v51 الأربعة تطبق خطوات التعلّم بعد دقيقة و10 دقائق، ثم فواصل المراجعة المتدرجة. لا يُنهى درس المراجعة إلا بعد حفظ تقييم كل كلمة.</p>
  </section>;
}

function SourceLessonPracticeView({ lesson, onBack, onComplete }: { lesson: LessonContent; onBack: () => void; onComplete: (percentage: number) => void }) {
  const exercises = useMemo(() => lesson.steps.flatMap((step) =>
    step.type === 'exercises' || step.type === 'review' ? step.items as ExerciseItem[] : []
  ), [lesson]);
  const [index, setIndex] = useState(0);
  const [response, setResponse] = useState('');
  const [checked, setChecked] = useState(false);
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [finished, setFinished] = useState(false);
  if (!exercises.length) return <EmptyState title="لا توجد تدريبات مسجلة لهذا الدرس" description="لا يحتوي ملف الدرس الأصلي على أسئلة قابلة للتدريب؛ لم نضف أسئلة بديلة." />;
  const exercise = exercises[index];
  const correct = checked && isExerciseCorrect(exercise, response);
  const continueExercise = () => {
    if (index + 1 >= exercises.length) {
      const score = calculateLessonScore(exercises, responses);
      onComplete(score.percentage);
      setFinished(true);
      return;
    }
    setIndex((value) => value + 1);
    setResponse('');
    setChecked(false);
  };
  if (finished) {
    const score = calculateLessonScore(exercises, responses);
    return <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 text-center" dir="rtl">
      <div className="text-4xl">🎯</div><h3 className="text-xl font-black">انتهى تدريب {lesson.title}</h3>
      <p className="text-3xl font-black text-indigo-700">{score.percentage}%</p>
      <p className="text-sm text-slate-600">{score.correct} إجابات صحيحة من {score.total}</p>
      <button type="button" onClick={onBack} className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white">العودة</button>
    </section>;
  }
  return <section className="space-y-4" dir="rtl">
    <button type="button" onClick={onBack} className="text-sm font-semibold text-indigo-700">← العودة إلى المسار</button>
    <div className="flex items-center justify-between"><h3 className="font-black text-slate-900">🏋️ تدريب {lesson.title}</h3><span className="text-xs text-slate-500">{index + 1} / {exercises.length}</span></div>
    <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-600" style={{ width: (index + 1) / exercises.length * 100 + '%' }} /></div>
    {typeof (exercise.metadata as Record<string, unknown> | undefined)?.passage === 'string' && <div className="rounded-2xl bg-indigo-50 p-4"><p dir="ltr" className="text-left leading-7">{String((exercise.metadata as Record<string, unknown>).passage)}</p>{typeof (exercise.metadata as Record<string, unknown>).passageTranslation === 'string' && <p className="mt-3 border-t border-indigo-100 pt-3 text-sm leading-7 text-slate-600">{String((exercise.metadata as Record<string, unknown>).passageTranslation)}</p>}</div>}
    {exercise.audio && <div className="rounded-xl border border-slate-200 bg-white p-3"><AudioActionButton text={exercise.prompt} audio={exercise.audio} options={{ language: 'en', dialect: 'US' }} /></div>}
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <p className="text-xs text-indigo-600">{exercise.type}</p><h4 className="mt-2 text-lg font-bold leading-7">{exercise.prompt}</h4>
      {exercise.options?.length ? <div className="mt-4 space-y-2">{exercise.options.map((option, optionIndex) => <button key={optionIndex} type="button" disabled={checked} onClick={() => { setResponse(option); setResponses((previous) => ({ ...previous, [exercise.id]: option })); }} className={'w-full rounded-xl border p-3 text-right text-sm font-semibold ' + (response === option ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white')} dir="auto">{option}</button>)}</div> : <input value={response} disabled={checked} onChange={(event) => { setResponse(event.target.value); setResponses((previous) => ({ ...previous, [exercise.id]: event.target.value })); }} className="mt-4 w-full rounded-xl border border-slate-200 p-3" dir="auto" placeholder="اكتب إجابتك" />}
      {checked && <div className={'mt-4 rounded-xl p-3 text-sm ' + (correct ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800')}><b>{correct ? 'إجابة صحيحة' : 'إجابة غير صحيحة'}</b>{!correct && <p className="mt-1">الإجابة الصحيحة: {exercise.answer}</p>}{exercise.hint && <p className="mt-1">{exercise.hint}</p>}</div>}
      {!checked ? <button type="button" disabled={!response.trim()} onClick={() => setChecked(true)} className="mt-4 w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white disabled:bg-slate-300">تحقق</button> : <button type="button" onClick={continueExercise} className="mt-4 w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white">{index + 1 === exercises.length ? 'إنهاء التدريب' : 'السؤال التالي'}</button>}
    </div>
    <p className="text-xs text-slate-500">الأسئلة والاختيارات مأخوذة من ملف الدرس الأصلي، ولا تُضاف أسئلة جديدة.</p>
  </section>;
}

function ProgressView({ registry, lessonProgress }: { registry: ContentRegistry; lessonProgress: Record<string, { percentage: number; completedAt: string }> }) {
  const state = readHe1();
  const pathLessons = registry.lessons.filter((lesson) => lesson.metadata?.sourceSection === 'L');
  const pathTotal = pathLessons.length * 3;
  const pathCompleted = Math.min(pathTotal, Math.max(0, typeof state.p === 'number' ? Math.floor(state.p) : 0));
  const immersionProgress = state.lp && typeof state.lp === 'object' && !Array.isArray(state.lp) ? state.lp as Record<string, unknown> : {};
  const dialogueCompleted = Object.values(immersionProgress).filter((value) => typeof value === 'number' && value >= 5).length;
  const completedLessons = Object.values(lessonProgress).filter((item) => item.percentage >= 100).length;
  const averageScore = Object.keys(lessonProgress).length ? Math.round(Object.values(lessonProgress).reduce((sum, item) => sum + item.percentage, 0) / Object.keys(lessonProgress).length) : 0;
  const storiesRead = Array.isArray(state.rd2) ? state.rd2.filter((id): id is string => typeof id === 'string').length : 0;
  const reviewRecords = readVocabularyReviews();
  const vocabularyWords = registry.vocabulary.filter((pack): pack is VocabularyPackContent => pack.type === 'vocabulary-pack').flatMap((pack) => pack.words);
  const reviewedWords = vocabularyWords.filter((word) => !!reviewRecords[word.id]).length;
  const dueWords = vocabularyWords.filter((word) => !reviewRecords[word.id] || reviewRecords[word.id].nextReviewAt <= Date.now()).length;
  const totalXp = typeof state.xp === 'number' && Number.isFinite(state.xp) ? state.xp : 0;
  const today = new Date().toDateString();
  const todayXp = state.td === today || (!state.td && state.last === today)
    ? (typeof state.today === 'number' && Number.isFinite(state.today) ? state.today : 0) : 0;
  const goal = typeof state.goal === 'number' && state.goal > 0 ? state.goal : 50;
  return <section className="space-y-4" dir="rtl">
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {[['إجمالي XP', String(totalXp)], ['XP اليوم', `${todayXp} / ${goal}`], ['دروس مكتملة', String(completedLessons)], ['متوسط النتائج', averageScore + '%']].map(([label, value]) => <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-black text-indigo-700">{value}</p></article>)}
    </div>
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="font-black text-slate-900">مسار التعلّم</h3>
      <div className="flex items-center justify-between text-sm"><span>عُقد المسار المكتملة</span><b>{pathCompleted} / {pathTotal}</b></div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-600" style={{ width: pathTotal ? pathCompleted / pathTotal * 100 + '%' : '0%' }} /></div>
      <div className="flex items-center justify-between text-sm"><span>متوسط نتائج الدروس</span><b>{averageScore}%</b></div>
      <div className="flex items-center justify-between text-sm"><span>حوارات الانغماس المكتملة</span><b>{dialogueCompleted} / {registry.dialogues.filter((item) => !item.id.startsWith('immersion-')).length}</b></div>
      <div className="flex items-center justify-between text-sm"><span>القصص المقروءة</span><b>{storiesRead}</b></div>
      <div className="flex items-center justify-between text-sm"><span>بطاقات تمت مراجعتها</span><b>{reviewedWords} / {vocabularyWords.length}</b></div>
      <div className="flex items-center justify-between text-sm"><span>بطاقات مستحقة الآن</span><b>{dueWords}</b></div>
    </section>
    <p className="text-xs leading-6 text-slate-500">تعرض هذه الصفحة سجلات v51 المحلية: نقاط XP، الهدف اليومي، سلسلة الأيام، مسار التعلّم والقصص. قد تختلف بعض أعداد الحوارات حسب بيانات المقرر، ولا توجد مزامنة سحابية مؤكدة لهذه الأرقام.</p>
  </section>;
}

function RewardsView() {
  const state = readHe1();
  const { user } = useAuth();
  const today = new Date().toDateString();
  const todayXp = state.td === today || (!state.td && state.last === today)
    ? (typeof state.today === 'number' && Number.isFinite(state.today) ? state.today : 0) : 0;
  const goal = typeof state.goal === 'number' && state.goal > 0 ? state.goal : 50;
  const localXp = typeof state.xp === 'number' && Number.isFinite(state.xp) ? state.xp : 0;
  const localCoins = typeof state.coins === 'number' && Number.isFinite(state.coins) ? state.coins : 0;
  const streak = typeof state.streak === 'number' && Number.isFinite(state.streak) ? state.streak : 0;
  const chestClaimed = state.chest === today;
  const [trustedBalance, setTrustedBalance] = useState<{ xp: number; coins: number } | null>(null);
  const [taskResults, setTaskResults] = useState<Partial<Record<V51DailyTaskId, V51DailyTaskResult['task']>>>({});
  const [taskBusy, setTaskBusy] = useState<V51DailyTaskId | null>(null);
  const [taskError, setTaskError] = useState('');
  const [chestResult, setChestResult] = useState<V51MysteryChestResult['chest'] | null>(null);
  const [chestBusy, setChestBusy] = useState(false);
  const [chestError, setChestError] = useState('');
  const chestOperationId = useRef<string | null>(null);
  const operationIds = useRef<Partial<Record<V51DailyTaskId, string>>>({});

  useEffect(() => {
    if (!user?.id) { setTrustedBalance(null); return; }
    let active = true;
    void loadTrustedEconomyBalance(user.id).then((balance) => {
      if (active) setTrustedBalance(balance);
    }).catch((error: unknown) => {
      console.error('Could not load trusted economy balance:', error);
      if (active) setTaskError('تعذر تحميل أرصدة الحساب من سجل المكافآت السحابي.');
    });
    return () => { active = false; };
  }, [user?.id]);

  const claimTask = async (taskId: V51DailyTaskId) => {
    if (!user?.id || taskBusy) return;
    const operationId = operationIds.current[taskId] ?? crypto.randomUUID();
    operationIds.current[taskId] = operationId;
    setTaskBusy(taskId);
    setTaskError('');
    try {
      const result = await claimV51DailyTask(taskId, operationId);
      setTaskResults((previous) => ({ ...previous, [taskId]: result.task }));
      if (result.task.status === 'claimed') {
        delete operationIds.current[taskId];
        const balance = await loadTrustedEconomyBalance(user.id);
        setTrustedBalance(balance);
      }
    } catch (error) {
      console.error('Daily task claim could not be verified:', error);
      setTaskError('تعذر التحقق من المهمة أو استلام مكافأتها. أعد المحاولة؛ سيُستخدم معرّف العملية نفسه لمنع تكرار المكافأة.');
    } finally {
      setTaskBusy(null);
    }
  };

  const claimMysteryChest = async () => {
    if (!user?.id || chestBusy) return;
    chestOperationId.current ??= crypto.randomUUID();
    setChestBusy(true);
    setChestError('');
    try {
      const result = await claimV51MysteryChest(chestOperationId.current);
      setChestResult(result.chest);
      if (result.chest.status === 'claimed') {
        chestOperationId.current = null;
        const balance = await loadTrustedEconomyBalance(user.id);
        setTrustedBalance(balance);
      }
    } catch (error) {
      console.error('Mystery chest claim could not be verified:', error);
      setChestError('تعذر فتح الصندوق الآن. أعد المحاولة؛ سيظل معرّف العملية نفسه لمنع تكرار المكافأة.');
    } finally {
      setChestBusy(false);
    }
  };

  const dailyTasks: Array<{ id: V51DailyTaskId; title: string; goal: number }> = [
    { id: 'xp', title: 'اكسب 30 XP', goal: 30 },
    { id: 'cd', title: 'راجع 5 بطاقات', goal: 5 },
    { id: 'mn', title: 'ادرس 5 دقائق', goal: 5 },
  ];

  return <section className="space-y-4" dir="rtl">
    <div className="grid gap-3 sm:grid-cols-2">
      {[['رصيد الخبرة XP', trustedBalance?.xp ?? localXp, '⭐'], ['رصيد العملات', trustedBalance?.coins ?? localCoins, '🪙'], ['خبرة اليوم', todayXp, '📅'], ['سلسلة الأيام', streak, '🔥']].map(([label, value, icon]) => <article key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{String(icon)} {String(label)}</p><p className="mt-2 text-3xl font-black text-indigo-700">{String(value)}</p></article>)}
    </div>
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between gap-3"><div><h3 className="font-black">🎁 الصندوق اليومي</h3><p className="mt-1 text-xs text-slate-500">{chestClaimed ? 'تم تسجيل استلامه اليوم.' : 'حالة الصندوق محفوظة في سجل v51.'}</p></div><span className="text-3xl">{chestClaimed ? '✅' : '🎁'}</span></div>
      <div className="mt-3 flex items-center justify-between text-sm"><span>التقدم نحو هدف اليوم</span><b>{todayXp} / {goal} XP</b></div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: Math.min(100, todayXp / goal * 100) + '%' }} /></div>
    </section>
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <div><h3 className="font-black">🎯 تحديات اليوم</h3><p className="mt-1 text-xs leading-5 text-slate-500">تُحسب من سجل XP ومراجعات المفردات ووقت الدراسة المسجل من الخادم. مكافأة كل مهمة 10 عملات.</p></div>
      {!user?.id && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">سجّل الدخول لاستخدام المهام اليومية المتزامنة والمكافآت السحابية.</p>}
      {dailyTasks.map((task) => {
        const result = taskResults[task.id];
        const rawProgress = result?.progress ?? 0;
        const progress = task.id === 'mn' ? Math.floor(rawProgress / 60) : rawProgress;
        const target = task.id === 'mn' ? 5 : task.goal;
        const claimed = result?.status === 'claimed';
        return <article key={task.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-3"><b>{task.title}</b><span className="text-xs text-slate-500">{Math.min(progress, target)} / {target}</span></div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-indigo-600" style={{ width: Math.min(100, progress / target * 100) + '%' }} /></div>
          <button type="button" disabled={!user?.id || taskBusy !== null || claimed} onClick={() => void claimTask(task.id)} className="mt-3 w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-300">
            {taskBusy === task.id ? 'جارٍ التحقق…' : claimed ? '✓ تم استلام 10 عملات' : 'تحقق واستلم 10 🪙'}
          </button>
        </article>;
      })}
      {taskError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{taskError}</p>}
    </section>
    <section className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-5">
      <div className="flex items-center justify-between gap-3">
        <div><h3 className="font-black text-amber-950">🎁 صندوق الغموض</h3><p className="mt-1 text-xs leading-5 text-amber-900">افتح صندوقًا بعد كل 4 دروس مكتملة ومتحقق منها. المكافأة تُختار عشوائيًا على الخادم.</p></div>
        <span className="text-3xl">🎁</span>
      </div>
      {chestResult?.status === 'in_progress' && <p className="text-sm text-amber-950">تقدمك: {chestResult.completed_lessons ?? 0} / {chestResult.required_lessons ?? 4} دروس للصندوق التالي.</p>}
      {chestResult?.status === 'claimed' && <p className="text-sm font-semibold text-emerald-800">{chestResult.already_claimed ? 'تم استلام هذا الصندوق سابقًا.' : 'تم فتح الصندوق وإضافة المكافأة إلى سجلاتك السحابية.'}</p>}
      <button type="button" disabled={!user?.id || chestBusy} onClick={() => void claimMysteryChest()} className="w-full rounded-xl bg-amber-500 px-4 py-3 font-bold text-amber-950 disabled:bg-slate-300">
        {chestBusy ? 'جارٍ فتح الصندوق…' : 'تحقق وافتح الصندوق'}
      </button>
      {chestError && <p role="alert" className="rounded-xl bg-rose-100 p-3 text-sm text-rose-800">{chestError}</p>}
      {!user?.id && <p className="text-xs text-amber-900">سجّل الدخول لفتح الصناديق بمكافآت موثوقة ومتزامنة.</p>}
    </section>
    <p className="text-xs leading-6 text-slate-500">أرصدة الحساب المسجل تُقرأ من سجلات XP والعملات السحابية. أما بيانات الضيف فتبقى محلية. مهام اليوم والصناديق لا تقبل أرقام تقدم يرسلها المتصفح.</p>
  </section>;
}

function AchievementsView({ data, registry, lessonProgress }: { data?: unknown; registry: ContentRegistry; lessonProgress: Record<string, { percentage: number; completedAt: string }> }) {
  const { user } = useAuth();
  const [trustedAchievementIds, setTrustedAchievementIds] = useState<string[]>([]);
  const [trustedAchievementsReady, setTrustedAchievementsReady] = useState(!user?.id);
  useEffect(() => {
    if (!user?.id) {
      setTrustedAchievementIds([]);
      setTrustedAchievementsReady(true);
      return;
    }
    let active = true;
    setTrustedAchievementsReady(false);
    void loadTrustedAchievements(user.id).then((rows) => {
      if (active) setTrustedAchievementIds(rows.map((row) => row.achievement_id));
    }).catch((error: unknown) => {
      console.error('Could not load trusted achievements:', error);
      if (active) setTrustedAchievementIds([]);
    }).finally(() => {
      if (active) setTrustedAchievementsReady(true);
    });
    return () => { active = false; };
  }, [user?.id]);
  if (!data || typeof data !== 'object' || Array.isArray(data)) return <EmptyState title="بيانات الإنجازات غير متاحة" description="لم يتم العثور على ملف إنجازات صالح في سجل المحتوى." />;
  const metadata = (data as Record<string, unknown>).metadata;
  const achievements = metadata && typeof metadata === 'object' && !Array.isArray(metadata)
    ? (metadata as Record<string, unknown>).achievements : undefined;
  if (!Array.isArray(achievements)) return <EmptyState title="بيانات الإنجازات غير مكتملة" description="لا يحتوي ملف المصدر على قائمة إنجازات قابلة للعرض." />;
  const state = readHe1();
  const reviews = readVocabularyReviews();
  const reviewCount = Object.keys(reviews).length;
  const learnedWordKeys = new Set<string>(Array.isArray(state.learned) ? state.learned.filter((item): item is string => typeof item === 'string') : []);
  registry.lessons.filter((lesson) => lessonProgress[lesson.id]?.percentage >= 100).forEach((lesson) => {
    lesson.steps.forEach((step) => {
      if (step.type !== 'vocabulary') return;
      (step.items as WordItem[]).forEach((word) => {
        const sourceKey = typeof word.metadata?.sourceKey === 'string' ? word.metadata.sourceKey : word.id;
        learnedWordKeys.add(sourceKey);
      });
    });
  });
  const learnedCount = learnedWordKeys.size;
  const xp = typeof state.xp === 'number' ? state.xp : 0;
  const coins = typeof state.coins === 'number' ? state.coins : 0;
  const streak = typeof state.streak === 'number' ? state.streak : 0;
  const supported: Record<string, boolean> = {
    xp100: xp >= 100, xp500: xp >= 500, xp1000: xp >= 1000,
    st3: streak >= 3, st7: streak >= 7, st30: streak >= 30,
    lw10: learnedCount >= 10, lw25: learnedCount >= 25,
    c100: coins >= 100, cd10: reviewCount >= 10, tm60: (typeof state.sec === 'number' ? state.sec : 0) >= 3600,
  };
  const unsupported = new Set(['cw3', 'sp10']);
  return <section className="grid gap-3 sm:grid-cols-2" dir="rtl">
    {achievements.map((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
      const achievement = item as Record<string, unknown>;
      if (typeof achievement.id !== 'string' || typeof achievement.title !== 'string') return null;
      const available = Object.prototype.hasOwnProperty.call(supported, achievement.id);
      const unlocked = user?.id ? trustedAchievementIds.includes(achievement.id) : available && supported[achievement.id];
      const notTracked = !user?.id && unsupported.has(achievement.id) && !unlocked;
      return <article key={achievement.id} className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-3"><span className="text-2xl">{typeof achievement.icon === 'string' ? achievement.icon : '🏅'}</span><div className="min-w-0 flex-1"><b className="block text-sm text-slate-900">{achievement.title}</b><span className="text-xs text-slate-500">{user?.id && !trustedAchievementsReady ? 'جارٍ تحميل إنجازات الحساب…' : unlocked ? 'تم فتح الإنجاز' : notTracked ? 'يتطلب تفعيل مقياسه' : 'لم يتحقق الشرط بعد'}</span></div><span>{user?.id && !trustedAchievementsReady ? '…' : unlocked ? '✓' : notTracked ? '—' : '🔒'}</span></div>
      </article>;
    })}
    <p className="text-xs leading-6 text-slate-500 sm:col-span-2">شروط الإنجازات مأخوذة من قائمة v51. لا نعرض الإنجازات غير المدعومة على أنها مكتملة؛ للحسابات المسجلة، تُفتح إنجازات الكلمات المخصصة وتحدّي السرعة بعد تسجيل العمليات والتحقق منها على الخادم.</p>
  </section>;
}

export type { FeatureRoute };
