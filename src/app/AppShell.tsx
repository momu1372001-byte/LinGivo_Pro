import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { RouterProvider } from './router/RouterProvider';
import { useRouter } from './router/useRouter';
import { appConfig } from '@/app/configuration/appConfig';
import { ContentProvider, useContent } from '@/content/manifest/ContentProvider';
import type { WordItem } from '@/content/schemas/types';
import type { FeatureRoute } from '@/features/workspace/FeatureWorkspace';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { useAuth } from '@/features/auth/AuthProvider';
import { saveLessonProgress, syncLessonProgress } from '@/services/supabase/learningData';
import { persistV51Profile, readV51Profile, V51BootScreen, V51Onboarding, type V51Profile } from './V51Chrome';

const LessonBrowser = lazy(() => import('@/features/learning/LessonExperience').then((module) => ({ default: module.LessonBrowser })));
const LessonPlayer = lazy(() => import('@/features/learning/LessonExperience').then((module) => ({ default: module.LessonPlayer })));
const FeatureWorkspace = lazy(() => import('@/features/workspace/FeatureWorkspace').then((module) => ({ default: module.FeatureWorkspace })));
const AuthPage = lazy(() => import('@/features/auth/AuthPage').then((module) => ({ default: module.AuthPage })));
const AiTutorPage = lazy(() => import('@/features/ai/AiTutorPage').then((module) => ({ default: module.AiTutorPage })));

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
        dictionary={dictionary}
        onBack={() => navigate('lessons', { unitId: lesson.unitId })}
        onComplete={(id, percentage) => updateProgress((previous) => ({
          ...previous,
          [id]: { percentage, completedAt: new Date().toISOString() },
        }))}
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
        onSelectLesson={(id) => navigate('learning', { lessonId: id })}
        onBack={() => navigate('home')}
      />
    );
  }

  const totalLessons = units.reduce((sum, node) => sum + node.lessons.length, 0);
  const completedCount = completedLessonIds.size;
  return (
    <div className="space-y-6 v51-screen-content" dir="rtl">
      <header className="rounded-3xl bg-gradient-to-br from-indigo-700 to-violet-700 p-6 text-white">
        <p className="text-sm text-indigo-100">مسارك لتعلم الإنجليزية</p>
        <h2 className="mt-2 text-2xl font-black">ابدأ التعلم خطوة بخطوة</h2>
        <p className="mt-2 text-sm text-indigo-100">اختر وحدتك، تعلم الكلمات والجمل، ثم اختبر فهمك.</p>
        <div className="mt-5 flex items-center justify-between text-sm">
          <span>تقدمك في الكورس</span>
          <strong>{completedCount} / {totalLessons} درس</strong>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-white" style={{ width: `${totalLessons ? completedCount / totalLessons * 100 : 0}%` }} />
        </div>
      </header>
      <div className="grid gap-3">
        {units.map((node) => {
          const complete = node.lessons.filter((lesson) => completedLessonIds.has(lesson.id)).length;
          return (
            <button key={node.unit.id} type="button" onClick={() => navigate('lessons', { unitId: node.unit.id })} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-right transition hover:border-indigo-300 hover:bg-indigo-50">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-indigo-50 text-2xl">
                {typeof node.unit.icon === 'object' && node.unit.icon?.type === 'emoji' ? node.unit.icon.value : '📘'}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-slate-900">{node.unit.title}</span>
                <span className="mt-1 block text-sm text-slate-500">{node.unit.level} · {node.lessons.length} دروس</span>
                <span className="mt-2 block text-xs text-slate-500">{complete} مكتمل</span>
              </span>
              <span className="text-xl text-slate-400">‹</span>
            </button>
          );
        })}
      </div>
    </div>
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
  const { passwordRecovery } = useAuth();
  const [profile, setProfile] = useState<V51Profile>(() => readV51Profile());
  const [activeTab, setActiveTab] = useState<PrimaryTab>(() => tabForRoute(location.name));
  const [booting, setBooting] = useState(true);
  const [bootVisible, setBootVisible] = useState(true);

  useEffect(() => {
    if (passwordRecovery && location.name !== 'account') navigate('account');
  }, [passwordRecovery, location.name, navigate]);

  useEffect(() => {
    setActiveTab(tabForRoute(location.name));
  }, [location.name]);

  useEffect(() => {
    if (status === 'loading') return;
    let removeTimer = 0;
    const timer = window.setTimeout(() => {
      setBootVisible(false);
      removeTimer = window.setTimeout(() => setBooting(false), 500);
    }, 850);
    return () => { window.clearTimeout(timer); window.clearTimeout(removeTimer); };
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

  const completeOnboarding = (input: { name: string; goal: number; level: number }) => {
    const next = persistV51Profile(input);
    setProfile(next);
  };

  const isFeatureRoute = featureRoutes.some((route) => route === location.name);
  const selectTab = (tab: PrimaryTab) => {
    setActiveTab(tab);
    const destinations: Record<PrimaryTab, 'home' | 'dialogues' | 'stories' | 'practice' | 'progress'> = {
      learn: 'home', immerse: 'dialogues', stories: 'stories', train: 'practice', me: 'progress',
    };
    navigate(destinations[tab]);
  };

  if (booting) return <V51BootScreen exiting={!bootVisible} />;
  if (!profile.name) return <V51Onboarding onComplete={completeOnboarding} />;

  return (
    <div className="v51-app" dir="rtl">
      <main className="v51-scroll" key={location.name}>
        <Suspense fallback={<p role="status" className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500">جارٍ تحميل القسم…</p>}>
          {location.name === 'account' ? <AuthPage onBack={() => navigate('home')} />
            : location.name === 'tutor' ? <AiTutorPage onBack={() => navigate('home')} />
            : isFeatureRoute && result ? (
              <FeatureWorkspace route={location.name as FeatureRoute} params={location.params} registry={result.registry}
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
