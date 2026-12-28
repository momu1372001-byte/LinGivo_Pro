import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { RouterProvider } from './router/RouterProvider';
import { useRouter } from './router/useRouter';
import { appConfig } from '@/app/configuration/appConfig';
import { ContentProvider, useContent } from '@/content/manifest/ContentProvider';
import type { WordItem } from '@/content/schemas/types';
import type { FeatureRoute } from '@/features/workspace/FeatureWorkspace';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { useAuth } from '@/features/auth/AuthProvider';
import { saveLessonProgress, syncLessonProgress } from '@/services/supabase/learningData';

const LessonBrowser = lazy(() => import('@/features/learning/LessonExperience').then((module) => ({ default: module.LessonBrowser })));
const LessonPlayer = lazy(() => import('@/features/learning/LessonExperience').then((module) => ({ default: module.LessonPlayer })));
const FeatureWorkspace = lazy(() => import('@/features/workspace/FeatureWorkspace').then((module) => ({ default: module.FeatureWorkspace })));
const AuthPage = lazy(() => import('@/features/auth/AuthPage').then((module) => ({ default: module.AuthPage })));
const AiTutorPage = lazy(() => import('@/features/ai/AiTutorPage').then((module) => ({ default: module.AiTutorPage })));

const PROGRESS_KEY = 'lingivo.lesson-progress.v1';
type LessonProgress = Record<string, { percentage: number; completedAt: string }>;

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
    <div className="space-y-6" dir="rtl">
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

function CurrentScreen() {
  const { location, navigate } = useRouter();
  const { result } = useContent();
  const { passwordRecovery } = useAuth();

  useEffect(() => {
    if (passwordRecovery && location.name !== 'account') navigate('account');
  }, [passwordRecovery, location.name, navigate]);
  const isFeatureRoute = featureRoutes.some((route) => route === location.name);
  const title = location.name === 'account' ? 'الحساب'
    : location.name === 'tutor' ? 'المدرّس الذكي'
    : location.name === 'learning' ? 'الدرس'
    : location.name === 'lessons' ? 'دروس الوحدة'
    : location.name === 'home' ? 'الرئيسية' : 'Lingivo';

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 font-app text-slate-900">
      <main className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-indigo-700">Lingivo</p>
            <h1 className="mt-1 text-2xl font-black">{title}</h1>
          </div>
          <span className="rounded-full bg-white px-3 py-1 text-xs text-slate-500">مرجع المحتوى v51</span>
        </div>
        <nav aria-label="التنقل الرئيسي" className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-3">
          {[
            ['home', 'الرئيسية'], ['vocabulary', 'المفردات'], ['stories', 'القصص'],
            ['dialogues', 'الحوارات'], ['listening', 'الاستماع'], ['speaking', 'التحدث'], ['pronunciation', 'النطق'], ['practice', 'التدريب'], ['review', 'المراجعة'],
            ['progress', 'التقدم'], ['achievements', 'الإنجازات'], ['profile', 'الملف الشخصي'],
            ['settings', 'الإعدادات'], ['rewards', 'المكافآت'], ['premium', 'Plus'], ['account', 'الحساب'], ['tutor', 'المدرّس الذكي'],
          ].map(([route, label]) => (
            <button key={route} type="button" onClick={() => navigate(route as FeatureRoute | 'home' | 'account' | 'tutor')}
              aria-current={location.name === route ? 'page' : undefined}
              className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${location.name === route ? 'bg-indigo-600 text-white' : 'bg-slate-50 text-slate-600 hover:bg-indigo-50'}`}>
              {label}
            </button>
          ))}
        </nav>
        <Suspense fallback={<p role="status" className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500">جارٍ تحميل القسم…</p>}>
          {location.name === 'account' ? <AuthPage onBack={() => navigate('home')} />
            : location.name === 'tutor' ? <AiTutorPage onBack={() => navigate('home')} />
            : isFeatureRoute && result ? (
              <FeatureWorkspace route={location.name as FeatureRoute} params={location.params} registry={result.registry}
                onNavigate={(route, params) => navigate(route, params)} />
            ) : <ContentBrowser />}
        </Suspense>
      </main>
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
