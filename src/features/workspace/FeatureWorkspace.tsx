import { useMemo, useState } from 'react';
import type {
  DialogueContent,
  ExerciseItem,
  StoryContent,
  VocabularyPackContent,
} from '@/content/schemas/types';
import { calculateLessonScore, isExerciseCorrect } from '@/features/learning/lessonEngine';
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

function StoryQuiz({ exercises }: { exercises: ExerciseItem[] }) {
  const [index, setIndex] = useState(0);
  const [response, setResponse] = useState('');
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const [finished, setFinished] = useState(false);
  const current = exercises[index];

  if (!exercises.length) return null;
  if (finished) {
    const score = calculateLessonScore(exercises, responses);
    return (
      <section className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-5" dir="rtl" aria-live="polite">
        <h3 className="text-lg font-black text-slate-900">نتيجة اختبار القصة</h3>
        <p className="text-3xl font-black text-indigo-700">{score.percentage}%</p>
        <p className="text-sm text-slate-600">{score.correct} إجابات صحيحة من {score.total}</p>
        <button type="button" onClick={() => { setIndex(0); setResponse(''); setResponses({}); setChecked(false); setFinished(false); }} className="rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white">إعادة الاختبار</button>
      </section>
    );
  }

  const correct = checked && isExerciseCorrect(current, response);
  const advance = () => {
    const nextResponses = { ...responses, [current.id]: response };
    setResponses(nextResponses);
    if (index === exercises.length - 1) {
      setFinished(true);
      return;
    }
    setIndex((value) => value + 1);
    setResponse('');
    setChecked(false);
  };

  return (
    <section className="space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50 p-5" dir="rtl">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-black text-slate-900">اختبر فهمك للقصة</h3>
        <span className="text-xs text-slate-500">السؤال {index + 1} من {exercises.length}</span>
      </div>
      <p className="font-semibold leading-7 text-slate-800">{current.prompt}</p>
      {current.options?.length ? (
        <div className="grid gap-2">
          {current.options.map((option, optionIndex) => {
            const isAnswer = checked && isExerciseCorrect(current, option);
            const selected = response === option;
            return (
              <button key={optionIndex} type="button" disabled={checked} onClick={() => setResponse(option)}
                className={`rounded-xl border p-3 text-right ${isAnswer ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : selected ? 'border-indigo-500 bg-white' : 'border-slate-200 bg-white'}`}>
                {option}
              </button>
            );
          })}
        </div>
      ) : (
        <input value={response} disabled={checked} onChange={(event) => setResponse(event.target.value)} dir="auto"
          placeholder="اكتب إجابتك" className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm" />
      )}
      {checked && (
        <div className={`rounded-xl p-3 text-sm ${correct ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
          <p className="font-bold">{correct ? 'إجابة صحيحة! أحسنت' : 'الإجابة غير صحيحة'}</p>
          {!correct && <p className="mt-1">الإجابة الصحيحة: <strong dir="auto">{current.answer}</strong></p>}
          {current.explanation && <p className="mt-1">{current.explanation}</p>}
        </div>
      )}
      {!checked ? (
        <button type="button" disabled={!response.trim()} onClick={() => { setResponses((previous) => ({ ...previous, [current.id]: response })); setChecked(true); }}
          className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white disabled:bg-slate-300">تحقق من الإجابة</button>
      ) : (
        <button type="button" onClick={advance} className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white">
          {index === exercises.length - 1 ? 'عرض النتيجة' : 'السؤال التالي'}
        </button>
      )}
    </section>
  );
}

function StoryView({ stories, selectedId, onSelect }: { stories: StoryContent[]; selectedId?: string; onSelect: (id: string) => void }) {
  const selected = stories.find((story) => story.id === selectedId);
  if (selected) return <article className="space-y-4" dir="rtl">
    <button type="button" onClick={() => onSelect('')} className="text-sm font-semibold text-indigo-700">← كل القصص</button>
    <header className="rounded-2xl bg-white p-5">
      <p className="text-xs text-indigo-600">{selected.level} · {selected.pages.length} صفحات</p>
      <h3 className="mt-2 text-xl font-black">{selected.title}</h3>
    </header>
    {selected.pages.map((page, index) => <section key={page.id} className="rounded-2xl border border-slate-200 bg-white p-5">
      <p className="mb-3 text-xs text-slate-400">الصفحة {index + 1}</p>
      <p dir="ltr" className="text-left text-base leading-8 text-slate-800">{page.text}</p>
      {page.translation && <p className="mt-4 border-t border-slate-100 pt-3 text-sm leading-7 text-slate-600">{page.translation}</p>}
      <div className="mt-3"><AudioActionButton text={page.text} audio={page.audio} options={{ language: 'en', dialect: 'US' }} /></div>
    </section>)}
    {selected.quiz?.length ? <StoryQuiz key={selected.id} exercises={selected.quiz} /> : null}
  </article>;
  return <div className="grid gap-3 sm:grid-cols-2" dir="rtl">
    {stories.map((story) => <button key={story.id} type="button" onClick={() => onSelect(story.id)} className="rounded-2xl border border-slate-200 bg-white p-5 text-right transition hover:border-indigo-300 hover:bg-indigo-50">
      <p className="text-xs font-semibold text-indigo-600">{story.level} · {story.pages.length} صفحات</p>
      <h3 className="mt-2 font-bold text-slate-900">{story.title}</h3>
      <p className="mt-2 text-xs text-slate-500">{story.premium ? 'محتوى مميز' : 'قصة تعليمية'}</p>
    </button>)}
  </div>;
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
    {route === 'stories' && <StoryView stories={stories} selectedId={params.storyId} onSelect={(id) => onNavigate('stories', id ? { storyId: id } : {})} />}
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
