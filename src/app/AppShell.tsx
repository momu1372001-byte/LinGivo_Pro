import { RouterProvider } from './router/RouterProvider';
import { useRouter } from './router/useRouter';
import { appConfig } from '@/app/configuration/appConfig';
import { ContentProvider, useContent } from '@/content/manifest/ContentProvider';

function ContentBrowser() {
  const { status, unitsGroupedByLevel, result } = useContent();
  const { navigate } = useRouter();

  if (status === 'loading') return <p className="p-6 text-gray-500">جارٍ تحميل المحتوى…</p>;
  if (status === 'error') return <p className="p-6 text-red-600">تعذّر تحميل المحتوى.</p>;

  const issues = result?.registry.issues ?? [];
  const levels = Object.keys(unitsGroupedByLevel).sort();

  return (
    <div className="p-4">
      {levels.length === 0 && <p className="text-gray-500">لا يوجد محتوى مسجل بعد.</p>}
      {levels.map((level) => (
        <section key={level} className="mb-6">
          <h2 className="mb-2 text-lg font-bold">{level}</h2>
          <ul className="space-y-2">
            {unitsGroupedByLevel[level].map(({ unit, lessons }) => (
              <li key={unit.id} className="rounded-card border p-3">
                <button type="button" onClick={() => navigate('lessons', { unitId: unit.id })} className="w-full text-right">
                  <span className="mr-2">{typeof unit.icon === 'object' && unit.icon?.type === 'emoji' ? unit.icon.value : '📘'}</span>
                  <span className="font-semibold">{unit.title}</span>
                  <span className="block text-sm text-gray-500">{lessons.length} دروس</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {issues.length > 0 && (
        <section className="mt-6 rounded-card border border-amber-300 bg-amber-50 p-3 text-sm">
          <h3 className="font-semibold">تنبيهات المحتوى ({issues.length})</h3>
          <ul className="mt-1 list-inside list-disc">
            {issues.map((item, index) => <li key={`${item.sourceRef ?? 'content'}-${index}`}>{item.message}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

function CurrentScreen() {
  const { location } = useRouter();
  return (
    <div dir="rtl" className="font-app min-h-screen bg-white text-gray-900">
      <main className="mx-auto max-w-3xl p-6">
        <p className="text-sm text-gray-500">Lingivo</p>
        <h1 className="mt-2 mb-4 text-2xl font-bold">{location.name}</h1>
        <ContentBrowser />
      </main>
    </div>
  );
}

export default function AppShell() {
  const remote = appConfig.content.remoteBaseUrl
    ? { baseUrl: appConfig.content.remoteBaseUrl }
    : undefined;
  return (
    <RouterProvider>
      <ContentProvider remote={remote}>
        <CurrentScreen />
      </ContentProvider>
    </RouterProvider>
  );
}
