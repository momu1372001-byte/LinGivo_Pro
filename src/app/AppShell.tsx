import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { RouterProvider } from './router/RouterProvider';
import { useRouter } from './router/useRouter';
import { appConfig } from '@/app/configuration/appConfig';
import { ContentProvider, useContent } from '@/content/manifest/ContentProvider';
import type { WordItem } from '@/content/schemas/types';
import type { FeatureRoute } from '@/features/workspace/FeatureWorkspace';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { getLearnerStorageKeys, readScopedValue } from '@/services/storage/learnerStorage';
import { useAuth } from '@/features/auth/AuthProvider';
import { saveLessonProgress, syncLessonProgress } from '@/services/supabase/learningData';
import { submitTrustedLessonAttempt } from '@/services/supabase/lessonAttempts';
import { endMeasuredLearningSession, heartbeatMeasuredLearningSession, startMeasuredLearningSession } from '@/services/supabase/learningSessions';
import { persistV51Profile, readV51Profile, V51BootScreen, type V51Profile } from './V51Chrome';
import { V51Intro, type V51IntroResult } from './V51Intro';
import { V51LearnHome } from '@/features/learning/V51LearnHome';

const LessonBrowser = lazy(() => import('@/features/learning/LessonExperience').then((module) => ({ default: module.LessonBrowser })));
const LessonPlayer = lazy(() => import('@/features/learning/LessonExperience').then((module) => ({ default: module.LessonPlayer })));
const FeatureWorkspace = lazy(() => import('@/features/workspace/FeatureWorkspace').then((module) => ({ default: module.FeatureWorkspace })));
const AuthPage = lazy(() => import('@/features/auth/AuthPage').then((module) => ({ default: module.AuthPage })));
const AiTutorPage = lazy(() => import('@/features/ai/AiTutorPage').then((module) => ({ default: module.AiTutorPage })));
const ProfilePage = lazy(() => import('@/features/profile/ProfilePage').then((module) => ({ default: module.ProfilePage })));

const PROGRESS_KEY = 'lingivo.lesson-progress.v1';
type LessonProgress = Record<string, { percentage: number; completedAt: string }>;
type PrimaryTab = 'learn' | 'immerse' | 'stories' | 'train' | 'me';

function readProgress(storageKey = PROGRESS_KEY): LessonProgress {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
    return Object.fromEntries(Object.entries(stored).filter((entry): entry is [string, { percentage: number; completedAt: string }] => {
      const value = entry[1];
      return !!value && typeof value === 'object'
        && typeof value.percentage === 'number' && Number.isFinite(value.percentage)
        && value.percentage >= 0 && value.percentage <= 100
        && typeof value.completedAt === 'string' && !Number.isNaN(Date.parse(value.completedAt));
    }));
  } catch {
    return {};
  }
}

function ContentBrowser() {
  const { status, units, result } = useContent();
  const { location, navigate } = useRouter();
  const { user } = useAuth();
  const userId = user?.id;
  const progressKey = userId ? `${PROGRESS_KEY}.user.${userId}` : PROGRESS_KEY;
  const [progressState, setProgressState] = useState<{ storageKey: string; value: LessonProgress }>(() => ({ storageKey: PROGRESS_KEY, value: readProgress() }));
  const progress = progressState.storageKey === progressKey ? progressState.value : readProgress(progressKey);
  const [syncedUserId, setSyncedUserId] = useState<string | null>(null);
  const updateProgress = (updater: (previous: LessonProgress) => LessonProgress) => {
    setProgressState({ storageKey: progressKey, value: updater(progress) });
  };

  useEffect(() => {
    try { localStorage.setItem(progressKey, JSON.stringify(progress)); }
    catch { /* Progress remains available for the current session if storage is blocked. */ }
  }, [progress, progressKey]);

  useEffect(() => {
    const reset = () => {
      try { localStorage.removeItem(progressKey); } catch { /* State is still reset in memory. */ }
      setProgressState({ storageKey: progressKey, value: {} });
    };
    window.addEventListener('lingivo:progress-reset', reset);
    return () => window.removeEventListener('lingivo:progress-reset', reset);
  }, [progressKey]);

  useEffect(() => {
    if (!userId) {
      setSyncedUserId(null);
      return;
    }
    let active = true;
    setSyncedUserId(null);
    void syncLessonProgress(userId, readProgress(progressKey)).then((merged) => {
      if (!active) return;
      setProgressState({ storageKey: progressKey, value: merged });
      setSyncedUserId(userId);
    }).catch((error: unknown) => {
      console.error('Could not synchronize lesson progress:', error);
    });
    return () => { active = false; };
  }, [userId, progressKey]);

  useEffect(() => {
    if (userId && syncedUserId === userId) {
      void saveLessonProgress(userId, progress).catch((error: unknown) => {
        console.error('Could not save lesson progress:', error);
      });
    }
  }, [progress, progressKey, userId, syncedUserId]);

  useEffect(() => {
    const activeLessonId = location.name === 'learning' ? location.params.lessonId : undefined;
    if (!userId || !activeLessonId) return;
    let active = true;
    let sessionId: string | undefined;
    let heartbeatTimer: number | undefined;
    void startMeasuredLearningSession('lesson', activeLessonId).then((id) => {
      if (!active) {
        void endMeasuredLearningSession(id).catch((error: unknown) => console.error('Could not close inactive learning session:', error));
        return;
      }
      sessionId = id;
      heartbeatTimer = window.setInterval(() => {
        if (document.visibilityState !== 'visible') return;
        void heartbeatMeasuredLearningSession(id).catch((error: unknown) => {
          console.error('Learning session heartbeat will retry:', error);
        });
      }, 30000);
    }).catch((error: unknown) => {
      console.error('Server-measured learning time is unavailable:', error);
    });
    return () => {
      active = false;
      if (heartbeatTimer !== undefined) window.clearInterval(heartbeatTimer);
      if (sessionId) {
        void endMeasuredLearningSession(sessionId).catch((error: unknown) => {
          console.error('Could not close learning session:', error);
        });
      }
    };
  }, [userId, location.name, location.params.lessonId]);

  const registry = result?.registry;
  const dictionary = useMemo(() => {
    const words = new Map<string, WordItem>();
    for (const pack of registry?.vocabulary ?? []) {
      if (pack.type !== 'vocabulary-pack') continue;
      for (const word of pack.words) {
        const key = typeof word.metadata?.sourceKey === 'string' ? word.metadata.sourceKey : word.english.toLocaleLowerCase();
        words.set(key, word);
      }
    }
    return words;
  }, [registry?.vocabulary]);

  if (status === 'loading') return <p className="p-6 text-gray-500">جارٍ تحميل المحتوى…</p>;
  if (status === 'error' || !registry) return <p className="p-6 text-red-600">تعذّر تحميل المحتوى. حاول إعادة تحميل الصفحة.</p>;

  const completedLessonIds = new Set(Object.keys(progress));
  const lessonId = location.params.lessonId;
  if (location.name === 'learning' && lessonId) {
    const lesson = registry.lessons.find((item) => item.id === lessonId);
    if (!lesson) return <p className="p-6 text-rose-700">لم يتم العثور على هذا الدرس.</p>;
    return (
      <LessonPlayer
        lesson={lesson}
        sourceLessons={registry.lessons}
        dictionary={dictionary}
        sourceMode={location.params.sourceMode === 'practice' || location.params.sourceMode === 'review' || location.params.sourceMode === 'learn' ? location.params.sourceMode : undefined}
        sourceIndex={typeof lesson.metadata?.sourceIndex === 'number' ? lesson.metadata.sourceIndex : lesson.order - 1}
        draftKey={`lingivo.lesson-draft.v1.${userId ? encodeURIComponent(userId) : 'guest'}.${encodeURIComponent(lesson.id)}.${location.params.sourceMode ?? 'standard'}`}
        onBack={() => navigate(location.params.sourceMode ? 'home' : 'lessons', location.params.sourceMode ? undefined : { unitId: lesson.unitId })}
        onComplete={async (id, percentage, answers, durationSeconds, operationId) => {
          const verifiedPercentage = userId
            ? (await submitTrustedLessonAttempt(id, answers, durationSeconds, operationId)).attempt.score
            : percentage;
          updateProgress((previous) => ({ ...previous, [id]: { percentage: verifiedPercentage, completedAt: new Date().toISOString() } }));
          const sourceNodeIndex = Number(location.params.sourceNodeIndex);
          if (Number.isInteger(sourceNodeIndex) && sourceNodeIndex >= 0) {
            try {
              const raw: unknown = JSON.parse(readScopedValue(localStorage, getLearnerStorageKeys().state, getLearnerStorageKeys().state.endsWith('.guest') ? 'he1' : undefined) ?? '{}');
              const state = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
              const current = typeof state.p === 'number' ? state.p : 0;
              const stars = state.stars && typeof state.stars === 'object' && !Array.isArray(state.stars) ? state.stars as Record<string, unknown> : {};
              const nextStars = Math.max(typeof stars[String(sourceNodeIndex)] === 'number' ? stars[String(sourceNodeIndex)] as number : 0, verifiedPercentage >= 100 ? 3 : verifiedPercentage >= 80 ? 2 : 1);
              localStorage.setItem(getLearnerStorageKeys().state, JSON.stringify({ ...state, p: sourceNodeIndex === current ? current + 1 : current, stars: { ...stars, [String(sourceNodeIndex)]: nextStars } }));
            } catch { /* The lesson completion remains saved in the React progress store. */ }
          }
        }}
      />
    );
  }

  const selectedUnitId = location.params.unitId;
  if (location.name === 'lessons' && selectedUnitId) {
    const unit = units.find((node) => node.unit.id === selectedUnitId);
    if (!unit) return <p className="p-6 text-rose-700">لم يتم العثور على هذه الوحدة.</p>;
    return (
      <LessonBrowser
        unit={unit}
        completedLessonIds={completedLessonIds}
        onSelectLesson={(id) => {
          const selectedLesson = registry.lessons.find((item) => item.id === id);
          const sourceIndex = typeof selectedLesson?.metadata?.sourceIndex === 'number' ? selectedLesson.metadata.sourceIndex : 0;
          navigate('learning', selectedLesson?.metadata?.sourceSection === 'L'
            ? { lessonId: id, sourceMode: 'learn', sourceNodeIndex: String(sourceIndex * 3) }
            : { lessonId: id });
        }}
        onBack={() => navigate('home')}
      />
    );
  }

  return (
    <V51LearnHome registry={registry} onNavigate={(route, params) => navigate(route, params)} />
  );
}

const featureRoutes: FeatureRoute[] = [
  'vocabulary', 'stories', 'dialogues', 'speaking', 'listening', 'pronunciation',
  'review', 'practice', 'progress', 'achievements', 'rewards', 'profile', 'settings', 'premium',
];

const tabs: Array<{ id: PrimaryTab; label: string; color: string }> = [
  { id: 'learn', label: 'تعلَّم', color: '#8a55d9' },
  { id: 'immerse', label: 'انغمس', color: '#e8369f' },
  { id: 'stories', label: 'القصص', color: '#1e7bff' },
  { id: 'train', label: 'تدرّب', color: '#ffa200' },
  { id: 'me', label: 'أنا', color: '#2bc48a' },
];

function tabForRoute(route: string): PrimaryTab {
  if (route === 'stories') return 'stories';
  if (route === 'dialogues' || route === 'tutor') return 'immerse';
  if (['practice', 'review', 'listening', 'pronunciation', 'speaking'].includes(route)) return 'train';
  if (['progress', 'achievements', 'rewards', 'profile', 'settings', 'account', 'premium'].includes(route)) return 'me';
  return 'learn';
}

function CurrentScreen() {
  const { location, navigate } = useRouter();
  const { result, status } = useContent();
  const { passwordRecovery, user, loading: authLoading } = useAuth();
  const lessonProgressKey = user?.id ? `${PROGRESS_KEY}.user.${user.id}` : PROGRESS_KEY;
  const lessonProgress = readProgress(lessonProgressKey);
  const [profile, setProfile] = useState<V51Profile>(() => readV51Profile());
  const [activeTab, setActiveTab] = useState<PrimaryTab>(() => tabForRoute(location.name));
  const [booting, setBooting] = useState(true);
  const [bootVisible, setBootVisible] = useState(true);
  const [forceIntro, setForceIntro] = useState(() => new URLSearchParams(window.location.search).has('intro'));

  useEffect(() => {
    if (!authLoading) setProfile(readV51Profile());
  }, [authLoading, user?.id]);

  useEffect(() => {
    if (passwordRecovery && location.name !== 'account') navigate('account');
  }, [passwordRecovery, location.name, navigate]);

  useEffect(() => {
    if (user && !profile.name) {
      const metadataName = user.user_metadata.display_name;
      const accountName = typeof metadataName === 'string' && metadataName.trim()
        ? metadataName.trim()
        : user.email?.split('@')[0] || 'Learner';
      setProfile(persistV51Profile({ name: accountName, goal: 50, level: 0 }));
    }
  }, [user, profile.name]);

  useEffect(() => {
    setActiveTab(tabForRoute(location.name));
  }, [location.name]);

  useEffect(() => {
    const handleProfileUpdate = (event: Event) => {
      const detail = (event as CustomEvent<{ name?: string; goal?: number; theme?: string }>).detail;
      if (!detail) return;
      setProfile((previous) => ({ ...previous, name: typeof detail.name === 'string' ? detail.name : previous.name, goal: typeof detail.goal === 'number' ? detail.goal : previous.goal, theme: typeof detail.theme === 'string' ? detail.theme : previous.theme }));
    };
    window.addEventListener('lingivo:profile-updated', handleProfileUpdate);
    return () => window.removeEventListener('lingivo:profile-updated', handleProfileUpdate);
  }, []);

  useEffect(() => {
    if (status === 'loading') return;
    // Content is ready: do not hold the user behind an artificial 850ms splash delay.
    // Keep only a short fade-out so the transition remains smooth on mobile devices.
    setBootVisible(false);
    const removeTimer = window.setTimeout(() => setBooting(false), 120);
    return () => window.clearTimeout(removeTimer);
  }, [status]);

  useEffect(() => {
    const theme = profile.theme;
    const root = document.documentElement;
    if (theme === 'dark' || theme === 'light') root.dataset.theme = theme;
    else delete root.dataset.theme;
    const palettes: Record<string, [string, string]> = {
      g: ['#00d68f', '#00b878'], p: ['#8a55d9', '#6a3fb5'], b: ['#1e9bff', '#1478cc'],
      o: ['#ff8a1a', '#cc6a0a'], y: ['#f5a800', '#c98200'],
    };
    const colors = palettes[theme] ?? palettes.g;
    root.style.setProperty('--v51-green', colors[0]);
    root.style.setProperty('--v51-green-dark', colors[1]);
  }, [profile.theme]);

  const completeOnboarding = (input: V51IntroResult) => {
    const orderedSourceLessons = (result?.registry.lessons ?? [])
      .filter((lesson) => lesson.metadata?.sourceSection === 'L' || lesson.metadata?.sourceSection === 'NU')
      .sort((left, right) => {
        const leftSection = left.metadata?.sourceSection === 'L' ? 0 : 1;
        const rightSection = right.metadata?.sourceSection === 'L' ? 0 : 1;
        if (leftSection !== rightSection) return leftSection - rightSection;
        const leftIndex = typeof left.metadata?.sourceIndex === 'number' ? left.metadata.sourceIndex : left.order;
        const rightIndex = typeof right.metadata?.sourceIndex === 'number' ? right.metadata.sourceIndex : right.order;
        return leftIndex - rightIndex;
      });
    const initialLearnedWords = orderedSourceLessons
      .slice(0, input.level)
      .flatMap((lesson) => {
        const sourceData = lesson.metadata?.sourceData;
        if (!sourceData || typeof sourceData !== 'object' || Array.isArray(sourceData)) return [];
        const words = (sourceData as Record<string, unknown>).w;
        return Array.isArray(words) ? words.filter((word): word is string => typeof word === 'string') : [];
      });
    const next = persistV51Profile(input, initialLearnedWords);
    setProfile(next);
    setForceIntro(false);
    if (new URLSearchParams(window.location.search).has('intro')) window.history.replaceState({}, '', window.location.pathname);
    navigate('account');
  };

  const isFeatureRoute = featureRoutes.some((route) => route === location.name);
  const selectTab = (tab: PrimaryTab) => {
    setActiveTab(tab);
    const destinations: Record<PrimaryTab, 'home' | 'dialogues' | 'stories' | 'practice' | 'profile'> = {
      learn: 'home', immerse: 'dialogues', stories: 'stories', train: 'practice', me: 'profile',
    };
    navigate(destinations[tab]);
  };

  if (authLoading) return <V51BootScreen exiting={false} />;
  if (booting) return <V51BootScreen exiting={!bootVisible} />;
  if (forceIntro || (!profile.name && location.name !== 'account')) return <V51Intro onComplete={completeOnboarding} onAccount={() => navigate('account')} />;

  return (
    <div className="v51-app" dir="rtl">
      <main className="v51-scroll" key={`${location.name}:${user?.id ?? "guest"}`}>
        <Suspense fallback={<p role="status" className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500">جارٍ تحميل القسم…</p>}>
          {location.name === 'account' ? <AuthPage onBack={() => navigate('home')} />
            : location.name === 'tutor' ? <AiTutorPage onBack={() => navigate('home')} />
            : location.name === 'profile' ? <ProfilePage />
            : isFeatureRoute && result ? (
              <FeatureWorkspace route={location.name as FeatureRoute} params={location.params} registry={result.registry} lessonProgress={lessonProgress}
                onNavigate={(route, params) => navigate(route, params)} />
            ) : <ContentBrowser />}
        </Suspense>
      </main>
      <nav className="v51-nav" aria-label="التنقل الرئيسي">
        {tabs.map((tab) => (
          <button key={tab.id} type="button" className={activeTab === tab.id ? 'active' : ''}
            style={{ '--tab-color': tab.color } as CSSProperties}
            aria-current={activeTab === tab.id ? 'page' : undefined}
            onClick={() => selectTab(tab.id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {tab.id === 'learn' ? <path d="M2 9l10-5 10 5-10 5zM6 12v5c3 3 9 3 12 0v-5" />
                : tab.id === 'train' ? <path d="M3 8v8M7 5v14M17 5v14M21 8v8M7 12h10" />
                  : tab.id === 'stories' ? <path d="M6 3h12v16H6zM6 19c0 2 12 2 12 0" />
                    : tab.id === 'immerse' ? <path d="M4 5h16v11H10l-5 4v-4H4z" />
                      : <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-5 16-5 16 0" /></>}
            </svg>
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

export default function AppShell() {
  const remote = appConfig.content.remoteBaseUrl
    ? { baseUrl: appConfig.content.remoteBaseUrl }
    : undefined;
  return (
    <ContentProvider remote={remote}>
      <AuthProvider>
        <RouterProvider>
          <CurrentScreen />
        </RouterProvider>
      </AuthProvider>
    </ContentProvider>
  );
}
