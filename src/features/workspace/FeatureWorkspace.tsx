import { useMemo, useState } from 'react';
import type {
  DialogueContent,
  StoryContent,
  VocabularyPackContent,
} from '@/content/schemas/types';
import type { ContentRegistry } from '@/content/manifest/registry';
import { AudioActionButton } from '@/components/audio/AudioActionButton';
import { audioService } from '@/services/audio/audioService';
import { SpeechPracticePanel } from '@/features/speaking/SpeechPracticePanel';

type FeatureRoute =
  | 'vocabulary' | 'stories' | 'dialogues' | 'speaking' | 'listening'
  | 'pronunciation' | 'review' | 'practice' | 'progress' | 'achievements'
  | 'rewards' | 'profile' | 'settings' | 'premium';

interface FeatureWorkspaceProps {
  route: FeatureRoute;
  params: Record<string, string>;
  registry: ContentRegistry;
  onNavigate: (route: 'home' | 'lessons' | 'learning' | FeatureRoute, params?: Record<string, string>) => void;
}

const FAVORITES_KEY = 'lingivo.vocabulary-favorites.v1';
const SETTINGS_KEY = 'lingivo.user-settings.v1';
const PROFILE_KEY = 'lingivo.user-profile.v1';
const PROGRESS_KEY = 'lingivo.lesson-progress.v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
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
  const [favorites, setFavorites] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? '[]') as string[]; }
    catch { return []; }
  });
  const words = useMemo(() => packs.flatMap((pack) => pack.words.map((word) => ({ ...word, packTitle: pack.title, packLevel: pack.level }))), [packs]);
  const visible = words.filter((word) => {
    const matches = !query || word.english.toLocaleLowerCase().includes(query.toLocaleLowerCase()) || word.translation.includes(query);
    return matches && (!favoritesOnly || favorites.includes(word.id));
  });
  function toggleFavorite(id: string) {
    setFavorites((previous) => {
      const next = previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id];
      try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(next)); } catch { /* session state remains usable */ }
      return next;
    });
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
              <button type="button" onClick={() => toggleFavorite(word.id)} aria-label={favorites.includes(word.id) ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'} className="rounded-lg p-2 text-xl hover:bg-amber-50">{favorites.includes(word.id) ? '★' : '☆'}</button>
            </div>
          </article>)}
        </div>}
    </section>
  );
}

function StoryView({ stories, selectedId, onSelect, onPremium }: { stories: StoryContent[]; selectedId?: string; onSelect: (id: string) => void; onPremium: () => void }) {
  type V51StoryState = { fav: string[]; read: string[]; rd2: string[]; xp: number; today: number; coins: number; last: string; td: string };
  const readState = (): V51StoryState => {
    const fallback: V51StoryState = { fav: [], read: [], rd2: [], xp: 0, today: 0, coins: 0, last: '', td: '' };
    try {
      const raw: unknown = JSON.parse(localStorage.getItem('he1') ?? 'null');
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
  const [section, setSection] = useState<'home' | 'mine'>('home');
  const [level, setLevel] = useState('all');
  const [reading, setReading] = useState(false);
  const [showTranslation, setShowTranslation] = useState(false);
  const [fontSize, setFontSize] = useState(24);
  const selected = stories.find((story) => story.id === selectedId);
  const storyEmoji = (story: StoryContent) => typeof story.metadata?.emoji === 'string' ? story.metadata.emoji : '📖';
  const storyColor = (story: StoryContent) => typeof story.metadata?.color === 'string' ? story.metadata.color : '#d6e8ff';
  const storyCategory = (story: StoryContent) => typeof story.metadata?.category === 'string' ? story.metadata.category : 'Daily Life';
  const persist = (next: V51StoryState) => {
    setSourceState(next);
    try {
      const raw: unknown = JSON.parse(localStorage.getItem('he1') ?? '{}');
      const current = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
      localStorage.setItem('he1', JSON.stringify({ ...current, fav: next.fav, read: next.read, rd2: next.rd2, xp: next.xp, today: next.today, coins: next.coins, last: next.last, td: next.td }));
    } catch { /* Keep story navigation available for this session if storage is unavailable. */ }
  };
  const toggleFavorite = (story: StoryContent) => {
    const key = 'st' + story.id;
    const fav = sourceState.fav.includes(key) ? sourceState.fav.filter((item) => item !== key) : [...sourceState.fav, key];
    persist({ ...sourceState, fav });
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
  const finishReading = () => {
    if (!selected) return;
    if (!sourceState.rd2.includes(selected.id)) {
      const today = new Date().toDateString();
      const todayXp = sourceState.td === today ? sourceState.today : 0;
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
      {selected.pages.map((page, index) => <section key={page.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <p className="text-xs text-slate-400">الفقرة {index + 1} / {selected.pages.length}</p>
        <p dir="ltr" className="text-left font-medium leading-[1.9] text-slate-900" style={{ fontSize }}>{page.text}</p>
        {showTranslation && page.translation && <p className="border-t border-slate-100 pt-3 text-right leading-8 text-slate-600">{page.translation}</p>}
        <div className="flex justify-start"><AudioActionButton text={page.text} audio={page.audio} options={{ language: 'en', dialect: 'US' }} /></div>
      </section>)}
      <button type="button" onClick={finishReading} disabled={isRead} className="w-full rounded-2xl bg-blue-600 px-5 py-4 font-bold text-white disabled:bg-emerald-600">
        {isRead ? '✓ تمت القراءة سابقًا' : 'أنهيت القراءة · +15 XP'}
      </button>
      <p className="text-center text-xs text-slate-500">{isRead ? 'تم تسجيل إكمال هذه القصة من قبل.' : 'تُمنح مكافأة القراءة مرة واحدة لكل قصة: 15 XP و5 عملات.'}</p>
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

function DialogueView({ dialogues, selectedId, onSelect }: { dialogues: DialogueContent[]; selectedId?: string; onSelect: (id: string) => void }) {
  const selected = dialogues.find((dialogue) => dialogue.id === selectedId);
  if (selected) return <section className="space-y-3" dir="rtl">
    <button type="button" onClick={() => onSelect('')} className="text-sm font-semibold text-indigo-700">← كل الحوارات</button>
    <header className="rounded-2xl bg-white p-5"><p className="text-xs text-indigo-600">{selected.level} · {selected.lines.length} جمل</p><h3 className="mt-1 text-xl font-black">{selected.title}</h3></header>
    {selected.lines.map((line, index) => <article key={line.id} className={`max-w-[92%] rounded-2xl p-4 ${index % 2 ? 'mr-auto bg-indigo-100' : 'ml-auto bg-white border border-slate-200'}`}>
      <p className="mb-1 text-xs font-bold text-indigo-700">{line.speaker}</p>
      <p dir="ltr" className="text-left font-semibold text-slate-900">{line.english}</p>
      {line.translation && <p className="mt-2 text-sm text-slate-600">{line.translation}</p>}
      <div className="mt-3"><AudioActionButton text={line.english} audio={line.audio} options={{ language: 'en', dialect: 'US' }} /></div>
    </article>)}
  </section>;
  return <div className="grid gap-3 sm:grid-cols-2" dir="rtl">
    {dialogues.map((dialogue) => <button key={dialogue.id} type="button" onClick={() => onSelect(dialogue.id)} className="rounded-2xl border border-slate-200 bg-white p-5 text-right hover:border-indigo-300">
      <p className="text-xs text-indigo-600">{dialogue.level} · {dialogue.lines.length} جمل</p><h3 className="mt-2 font-bold">{dialogue.title}</h3>
    </button>)}
  </div>;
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

export function FeatureWorkspace({ route, params, registry, onNavigate }: FeatureWorkspaceProps) {
  const [profile, setProfile] = useState(() => readJson(PROFILE_KEY, { displayName: '', dailyGoal: '15' }));
  const [settings, setSettings] = useState(() => readJson(SETTINGS_KEY, { fontScale: 'normal', reduceMotion: false, showTranslations: true, playbackRate: 1, volume: 1 }));
  const stories = registry.stories.filter((item): item is StoryContent => item.type === 'story');
  const dialogues = registry.dialogues.filter((item): item is DialogueContent => item.type === 'dialogue');
  const vocabulary = registry.vocabulary.filter((item): item is VocabularyPackContent => item.type === 'vocabulary-pack');
  const achievements = registry.vocabulary.find((item) => item.id === 'v51-achievements');
  const progress = readJson<Record<string, { percentage: number; completedAt: string }>>(PROGRESS_KEY, {});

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
  const [eyebrow, title, description] = titles[route];
  const back = () => onNavigate('home');

  return <div className="space-y-5">
    <PageHeading eyebrow={eyebrow} title={title} description={description} onBack={back} />
    {route === 'vocabulary' && <VocabularyView packs={vocabulary} />}
    {route === 'review' && <VocabularyView packs={vocabulary} favoritesOnly />}
    {route === 'stories' && <StoryView stories={stories} selectedId={params.storyId} onSelect={(id) => onNavigate('stories', id ? { storyId: id } : {})} onPremium={() => onNavigate('premium')} />}
    {route === 'dialogues' && <DialogueView dialogues={dialogues} selectedId={params.dialogueId} onSelect={(id) => onNavigate('dialogues', id ? { dialogueId: id } : {})} />}
    {route === 'listening' && <ListeningView stories={stories} dialogues={dialogues} />}
    {(route === 'speaking' || route === 'pronunciation') && <SpeechPracticePanel />}
    {route === 'practice' && <PracticeView packs={vocabulary} />}
    {route === 'progress' && <ProgressView progress={progress} lessonCount={registry.lessons.length} />}
    {route === 'achievements' && <DataView data={achievements} emptyTitle="بيانات الإنجازات غير متاحة" emptyDescription="لم يتم العثور على ملف إنجازات صالح في سجل المحتوى." />}
    {route === 'rewards' && <DataView data={registry.vocabulary.find((item) => item.id === 'v51-motivation')} emptyTitle="لا توجد بيانات مكافآت" emptyDescription="لا توجد بيانات مكافآت مسجلة في ملف المصدر الحالي؛ لن ننشئ أرصدة أو قواعد غير موجودة." />}
    {route === 'profile' && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5" dir="rtl">
      <label className="block text-sm font-semibold">اسم العرض<input value={profile.displayName} onChange={(event) => setProfile((p) => ({ ...p, displayName: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3" placeholder="اكتب اسمك" /></label>
      <label className="block text-sm font-semibold">هدف التعلم اليومي<select value={profile.dailyGoal} onChange={(event) => setProfile((p) => ({ ...p, dailyGoal: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3"><option value="5">5 دقائق</option><option value="10">10 دقائق</option><option value="15">15 دقيقة</option><option value="20">20 دقيقة</option><option value="30">30 دقيقة</option></select></label>
      <button type="button" onClick={() => { try { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); } catch { /* local preference */ } }} className="rounded-xl bg-indigo-600 px-5 py-3 font-bold text-white">حفظ الملف الشخصي</button>
      <p className="text-xs text-slate-500">هذه بيانات محلية وليست حسابًا سحابيًا. تسجيل الدخول والمزامنة ضمن المرحلة الثامنة.</p>
    </section>}
    {route === 'settings' && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5" dir="rtl">
      <label className="block text-sm font-semibold">حجم النص<select value={settings.fontScale} onChange={(event) => setSettings((p) => ({ ...p, fontScale: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3"><option value="small">صغير</option><option value="normal">متوسط</option><option value="large">كبير</option></select></label>
      <label className="block border-t border-slate-100 pt-4 text-sm font-semibold">سرعة النطق: {Number(settings.playbackRate).toFixed(1)}×<input type="range" min="0.5" max="1.5" step="0.1" value={settings.playbackRate} onChange={(event) => { const value = Number(event.target.value); setSettings((p) => ({ ...p, playbackRate: value })); audioService.setRate(value); }} className="mt-3 w-full" /></label>
      <label className="block border-t border-slate-100 pt-4 text-sm font-semibold">مستوى الصوت: {Math.round(Number(settings.volume) * 100)}%<input type="range" min="0" max="1" step="0.05" value={settings.volume} onChange={(event) => { const value = Number(event.target.value); setSettings((p) => ({ ...p, volume: value })); audioService.setVolume(value); }} className="mt-3 w-full" /></label>
      <label className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm"><span>إظهار الترجمات</span><input type="checkbox" checked={settings.showTranslations} onChange={(event) => setSettings((p) => ({ ...p, showTranslations: event.target.checked }))} /></label>
      <label className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm"><span>تقليل الحركة</span><input type="checkbox" checked={settings.reduceMotion} onChange={(event) => setSettings((p) => ({ ...p, reduceMotion: event.target.checked }))} /></label>
      <button type="button" onClick={() => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* local preference */ } }} className="rounded-xl bg-indigo-600 px-5 py-3 font-bold text-white">حفظ التفضيلات</button>
    </section>}
    {route === 'premium' && <EmptyState title="خدمة الاشتراك غير مهيأة" description="لا يوجد مزود دفع أو حالة اشتراك موثقة في المشروع حتى الآن." />}
  </div>;
}

function PracticeView({ packs }: { packs: VocabularyPackContent[] }) {
  const words = packs.flatMap((pack) => pack.words);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  if (!words.length) return <EmptyState title="لا توجد كلمات للتدريب" description="أضف محتوى مفردات صالحًا إلى سجل المحتوى." />;
  const word = words[index % words.length];
  return <section className="space-y-4" dir="rtl">
    <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center">
      <p className="text-xs text-slate-400">بطاقة {index + 1} من {words.length}</p>
      <p dir="ltr" className="mt-6 text-3xl font-black text-slate-900">{word.english}</p>
      {revealed ? <p className="mt-4 text-xl font-semibold text-indigo-700">{word.translation || 'لا توجد ترجمة في المصدر'}</p> : <p className="mt-4 text-sm text-slate-400">حاول تذكر المعنى قبل إظهاره</p>}
      <button type="button" onClick={() => setRevealed((value) => !value)} className="mt-7 rounded-xl bg-indigo-600 px-5 py-3 font-bold text-white">{revealed ? 'إخفاء الإجابة' : 'إظهار الإجابة'}</button>
    </div>
    <button type="button" onClick={() => { setIndex((value) => (value + 1) % words.length); setRevealed(false); }} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-bold text-slate-700">الكلمة التالية</button>
  </section>;
}

function ProgressView({ progress, lessonCount }: { progress: Record<string, { percentage: number; completedAt: string }>; lessonCount: number }) {
  const entries = Object.entries(progress);
  const completed = entries.length;
  const average = completed ? Math.round(entries.reduce((sum, [, item]) => sum + item.percentage, 0) / completed) : 0;
  return <section className="grid gap-3 sm:grid-cols-3" dir="rtl">
    {[['الدروس المكتملة', `${completed} / ${lessonCount}`], ['متوسط النتائج', `${average}%`], ['المتبقي', String(Math.max(0, lessonCount - completed))]].map(([label, value]) => <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-black text-indigo-700">{value}</p></article>)}
    <p className="text-xs leading-6 text-slate-500 sm:col-span-3">تُقرأ هذه الأرقام من سجل إكمال الدروس المحلي الحالي. لا تتضمن مزامنة بين الأجهزة حتى تنفيذ المرحلة الثامنة.</p>
  </section>;
}

function DataView({ data, emptyTitle, emptyDescription }: { data?: unknown; emptyTitle: string; emptyDescription: string }) {
  if (!data) return <EmptyState title={emptyTitle} description={emptyDescription} />;
  const record = data as Record<string, unknown>;
  const rows = Object.entries(record).filter(([key]) => key !== 'metadata' && key !== 'schemaVersion' && key !== 'type');
  return <section className="grid gap-3 sm:grid-cols-2" dir="rtl">{rows.map(([key, value]) => <article key={key} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-400">{key}</p><p className="mt-1 break-words text-sm font-semibold text-slate-800">{typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : Array.isArray(value) ? `${value.length} عناصر` : 'بيانات منظمة'}</p></article>)}</section>;
}

export type { FeatureRoute };
