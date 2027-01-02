import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Bell, Globe2, LogOut, UserRound, Pencil, Target, Timer, Gauge, Volume2, VolumeX, Moon, RotateCcw, Trash2, ShoppingBag, Settings, X, Check } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthProvider';
import { getSupabaseClient } from '@/services/supabase/client';
import { useRouter } from '@/app/router/useRouter';
import { useContent } from '@/content/manifest/ContentProvider';
import { audioService } from '@/services/audio/audioService';
import { clearLessonProgress } from '@/services/supabase/learningData';
import { loadLearnerAccountSettings, saveLearnerAccountSettings, type LingivoUiLocale } from '@/services/supabase/learnerAccountData';
import { getLearnerStorageKeys, readScopedValue, writeScopedValue } from '@/services/storage/learnerStorage';

type V51State = {
  name: string; xp: number; coins: number; streak: number; last: string; sec: number; p: number;
  learned: string[]; read: string[]; rd2: string[]; dlg: string[]; stars: Record<string, number>;
  goal: number; av: string; th: string; own: string[]; days: string[]; today: number; td: string;
  inv: { hints: number; shield: number }; sl: boolean; mute: boolean; ps: number; appearance: 'system' | 'light' | 'dark'; pru: number;
};
type Sheet = 'settings' | 'shop' | 'notifications' | 'name' | 'account' | 'goal' | 'reset' | 'course' | 'premium' | 'language' | 'logout' | 'delete' | 'appearance' | null;
const LEGACY_PROFILE_KEY = 'lingivo.user-profile.v1';
const DEFAULT_STATE: V51State = {
  name: '', xp: 0, coins: 20, streak: 0, last: '', sec: 0, p: 0, learned: [], read: [], rd2: [], dlg: [],
  stars: {}, goal: 50, av: '🙂', th: 'g', own: ['th_g'], days: [], today: 0, td: '',
  inv: { hints: 3, shield: 0 }, sl: false, mute: false, ps: 2, appearance: 'system', pru: 0,
};
const BADGES = [
  ['🗣️', 'ناطق أصلي', (s: V51State) => s.xp >= 50],
  ['⏰', 'محترف الماراثون', (s: V51State) => s.streak >= 3],
  ['📚', 'خبير المفردات', (s: V51State) => s.learned.length >= 10],
  ['🔥', 'أسبوع كامل', (s: V51State) => s.streak >= 7],
  ['💎', 'جامع العملات', (s: V51State) => s.coins >= 100],
  ['🏅', 'المستوى 3', (s: V51State) => s.xp >= 400],
  ['🌟', 'نجم الدروس', (s: V51State) => Object.values(s.stars).filter((v) => v === 3).length >= 3],
  ['📖', 'قارئ نهم', (s: V51State) => s.rd2.length >= 3],
  ['🧠', 'حافظ 30 كلمة', (s: V51State) => s.learned.length >= 30],
  ['🚀', '1000 XP', (s: V51State) => s.xp >= 1000],
  ['💬', 'محاور', (s: V51State) => s.dlg.length >= 3],
  ['👑', 'المستوى 10', (s: V51State) => s.xp >= 1800],
] as const;
const SHOP = [
  { id: 'hint', emoji: '💡', name: '3 تلميحات', detail: 'تكشف لك الإجابة الصحيحة في التمرين', price: 15, kind: 'item' },
  { id: 'shield', emoji: '🛡️', name: 'درع المواظبة', detail: 'يحمي سلسلتك إذا فاتك يوم', price: 50, kind: 'item' },
  { id: 'th_g', emoji: '🟢', name: 'مظهر أخضر', detail: 'غيّر لون التطبيق', price: 0, kind: 'theme', theme: 'g' },
  { id: 'th_p', emoji: '🟣', name: 'مظهر بنفسجي', detail: 'غيّر لون التطبيق', price: 40, kind: 'theme', theme: 'p' },
  { id: 'th_b', emoji: '🔵', name: 'مظهر أزرق', detail: 'غيّر لون التطبيق', price: 40, kind: 'theme', theme: 'b' },
  { id: 'th_o', emoji: '🟠', name: 'مظهر برتقالي', detail: 'غيّر لون التطبيق', price: 40, kind: 'theme', theme: 'o' },
  ...['🦊', '🐼', '🦁', '🐯', '🐸'].map((emoji) => ({ id: 'av_' + emoji, emoji, name: 'صورة رمزية', detail: 'تظهر في ملفك الشخصي', price: 25, kind: 'avatar', avatar: emoji })),
] as const;
const PALETTES: Record<string, [string, string, string]> = {
  g: ['#00d68f', '#00b878', '#cdf7e9'], p: ['#8a55d9', '#6a3fb5', '#e3d6ff'],
  b: ['#1e9bff', '#1478cc', '#d6e8ff'], o: ['#ff8a1a', '#cc6a0a', '#ffe0c2'], y: ['#f5a800', '#c98200', '#fff0bf'],
};
function num(value: unknown, fallback = 0) { return typeof value === 'number' && Number.isFinite(value) ? value : fallback; }
function strings(value: unknown) { return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []; }
function objectNumbers(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))) as Record<string, number>;
}
function readState(storageKey: string): V51State {
  try {
    const legacyKey = storageKey === getLearnerStorageKeys().state ? 'he1' : undefined;
    const raw: unknown = JSON.parse(readScopedValue(localStorage, storageKey, legacyKey) || 'null');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULT_STATE };
    const x = raw as Record<string, unknown>;
    const inv = x.inv && typeof x.inv === 'object' ? x.inv as Record<string, unknown> : {};
    return {
      ...DEFAULT_STATE, ...x,
      name: typeof x.name === 'string' ? x.name : '',
      last: typeof x.last === 'string' ? x.last : '',
      xp: num(x.xp), coins: num(x.coins, 20), streak: num(x.streak), sec: num(x.sec), p: num(x.p),
      learned: strings(x.learned), read: strings(x.read), rd2: strings(x.rd2), dlg: strings(x.dlg),
      stars: objectNumbers(x.stars), days: strings(x.days), own: strings(x.own).length ? strings(x.own) : ['th_g'],
      goal: [30, 50, 100, 150].includes(num(x.goal)) ? num(x.goal) : 50,
      av: typeof x.av === 'string' ? x.av : '🙂', th: typeof x.th === 'string' ? x.th : 'g',
      today: num(x.today), td: typeof x.td === 'string' ? x.td : '',
      inv: { hints: num(inv.hints, 3), shield: num(inv.shield) },
      sl: Boolean(x.sl), mute: Boolean(x.mute), ps: [0, 1, 2].includes(num(x.ps, 2)) ? num(x.ps, 2) : 2,
      appearance: x.appearance === 'dark' || x.appearance === 'light' ? x.appearance : 'system', pru: num(x.pru),
    };
  } catch { return { ...DEFAULT_STATE }; }
}
function readLog(storageKey: string): Record<string, { xp?: number; cards?: number }> {
  try {
    const legacyKey = storageKey === getLearnerStorageKeys().activityLog ? 'he_plus' : undefined;
    const raw: unknown = JSON.parse(readScopedValue(localStorage, storageKey, legacyKey) || '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const log = (raw as Record<string, unknown>).log;
    return log && typeof log === 'object' && !Array.isArray(log) ? log as Record<string, { xp?: number; cards?: number }> : {};
  } catch { return {}; }
}
function safeName(value: string) { return value.trim().slice(0, 14); }
function saveState(state: V51State, userId?: string | null) {
  const keys = getLearnerStorageKeys(userId);
  writeScopedValue(localStorage, keys.state, JSON.stringify(state));
  writeScopedValue(localStorage, keys.profile, JSON.stringify({ displayName: state.name, dailyGoal: String(state.goal) }));
}
function fmtMinutes(minutes: number) { return minutes < 60 ? minutes + ' د' : (minutes / 60).toFixed(minutes < 600 ? 1 : 0) + ' س'; }
function languageLevel(unit: number) { return unit < 4 ? 'A1' : unit < 13 ? 'A2' : unit < 19 ? 'B1' : 'B2'; }

export function ProfilePage() {
  const { user, configured, signOut, loading: authLoading } = useAuth();
  const { navigate } = useRouter();
  const { units } = useContent();
  const ownerKey = user?.id ?? 'guest';
  const [data, setData] = useState<V51State>(() => {
    const stored = readState(getLearnerStorageKeys(user?.id).state);
    const accountName = typeof user?.user_metadata.display_name === 'string' ? user.user_metadata.display_name : user?.email?.split('@')[0] || '';
    return { ...stored, name: stored.name || accountName };
  });
  const [hydratedOwner, setHydratedOwner] = useState<string | null>(() => authLoading ? null : ownerKey);
  const [remoteSettingsOwner, setRemoteSettingsOwner] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [nameDraft, setNameDraft] = useState(data.name);
  const [confirmText, setConfirmText] = useState('');
  const [deleteAcknowledged, setDeleteAcknowledged] = useState(false);
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('hx_lang');
    return ['ar', 'en', 'fr', 'es', 'tr'].includes(saved || '') ? saved! : 'ar';
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [resetConfirm, setResetConfirm] = useState(false);
  const [importError, setImportError] = useState('');

  const log = useMemo(() => readLog(getLearnerStorageKeys(user?.id).activityLog), [ownerKey, data.xp, data.p, data.learned.length]);
  const unit = Math.min(24, Math.floor(data.p / 3));
  const level = Math.floor(data.xp / 200) + 1;
  const levelXp = data.xp % 200;
  const totalLessons = units.length ? units.length * 3 : 75;
  const coursePercent = Math.min(100, Math.round(Math.min(data.p, totalLessons) / totalLessons * 100));
  const goal = data.goal || 50;
  const dailyPercent = Math.min(100, Math.round(data.today * 100 / goal));
  const week = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date(Date.now() - (6 - index) * 86400000);
    const key = date.toLocaleDateString('sv');
    return { label: ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'][date.getDay()], xp: num(log[key]?.xp), active: data.days.includes(date.toDateString()), today: index === 6 };
  }), [log, data.days]);
  const weekXp = week.reduce((sum, day) => sum + day.xp, 0);
  const activeDays = week.filter((day) => day.active || day.xp > 0).length;
  const maxWeekXp = Math.max(30, ...week.map((day) => day.xp));
  const badges = BADGES.map(([emoji, title, check]) => ({ emoji, title, unlocked: check(data) }));
  const unlockedBadges = badges.filter((badge) => badge.unlocked).length;
  const nextBadge = badges.find((badge) => !badge.unlocked);
  const mastery = [
    { title: 'أساسي', start: 0, end: 12, color: '#00d68f' },
    { title: 'متوسط', start: 13, end: 18, color: '#1e7bff' },
    { title: 'متقدم', start: 19, end: 24, color: '#8a55d9' },
  ].map((group) => {
    const words = units.slice(group.start, group.end + 1).flatMap((node) => node.lessons.flatMap((lesson) =>
      lesson.steps.flatMap((step) => step.type === 'vocabulary' && Array.isArray(step.items)
        ? step.items.map((word: unknown) => { if (!word || typeof word !== 'object') return null; const item = word as { id?: unknown; english?: unknown }; return typeof item.id === 'string' && typeof item.english === 'string' ? { id: item.id, english: item.english } : null; }).filter((word): word is { id: string; english: string } => word !== null) : [])));
    const unique = Array.from(new Map(words.map((word) => [word.id, word])).values());
    const count = unique.filter((word) => data.learned.includes(word.id) || data.learned.includes(word.english) || data.learned.includes(word.english.toLocaleLowerCase())).length;
    return { title: group.title, count, total: unique.length, color: group.color };
  });
  const totalWords = mastery.reduce((sum, item) => sum + item.total, 0);
  const hasMasteryData = totalWords > 0;

  useEffect(() => {
    if (authLoading) return;
    const stored = readState(getLearnerStorageKeys(user?.id).state);
    const accountName = typeof user?.user_metadata.display_name === 'string' ? user.user_metadata.display_name : user?.email?.split('@')[0] || '';
    setData({ ...stored, name: stored.name || accountName });
    setHydratedOwner(ownerKey);
  }, [authLoading, ownerKey, user?.email, user?.user_metadata.display_name]);

  useEffect(() => {
    if (authLoading) return;
    if (!user?.id) { setRemoteSettingsOwner(null); return; }
    let active = true;
    setRemoteSettingsOwner(null);
    void loadLearnerAccountSettings(user.id).then((remote) => {
      if (!active) return;
      if (remote) {
        const prefs = remote.preferences;
        setData((current) => ({
          ...current,
          name: remote.displayName || current.name,
          goal: [30, 50, 100, 150].includes(Number(prefs.dailyGoal)) ? Number(prefs.dailyGoal) : current.goal,
          ps: [0, 1, 2].includes(Number(prefs.lessonPace)) ? Number(prefs.lessonPace) : current.ps,
          sl: typeof prefs.slowSpeech === 'boolean' ? prefs.slowSpeech : current.sl,
          mute: typeof prefs.muted === 'boolean' ? prefs.muted : current.mute,
          appearance: prefs.appearance === 'dark' || prefs.appearance === 'light' ? prefs.appearance : current.appearance,
          th: typeof prefs.theme === 'string' ? prefs.theme : current.th,
          av: typeof prefs.avatar === 'string' ? prefs.avatar : current.av,
        }));
        setLanguage(remote.uiLocale);
        try { localStorage.setItem('hx_lang', remote.uiLocale); } catch { /* UI remains active for this session. */ }
      }
      setRemoteSettingsOwner(user.id);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'تعذر تحميل إعدادات الحساب من السحابة.');
    });
    return () => { active = false; };
  }, [authLoading, user?.id]);

  useEffect(() => {
    if (!user?.id || remoteSettingsOwner !== user.id) return;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    void saveLearnerAccountSettings(user.id, {
      displayName: data.name,
      uiLocale: language as LingivoUiLocale,
      timeZone,
      preferences: { dailyGoal: data.goal, lessonPace: data.ps, slowSpeech: data.sl, muted: data.mute, appearance: data.appearance, theme: data.th, avatar: data.av },
    }).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : 'تعذر حفظ إعدادات الحساب في السحابة.');
    });
  }, [data.name, data.goal, data.ps, data.sl, data.mute, data.appearance, data.th, data.av, language, user?.id, remoteSettingsOwner]);
  useEffect(() => {
    const today = new Date().toDateString();
    if (data.td !== today) setData((previous) => ({ ...previous, today: !previous.td && previous.last === today ? previous.today : 0, td: today }));
  }, [data.td, data.last]);
  useEffect(() => {
    if (authLoading || hydratedOwner !== ownerKey) return;
    try { saveState(data, user?.id); } catch { setError('تعذر حفظ البيانات محليًا على هذا الجهاز.'); }
    window.dispatchEvent(new CustomEvent('lingivo:profile-updated', { detail: { name: data.name, goal: data.goal, theme: data.th } }));
  }, [data, authLoading, hydratedOwner, ownerKey, user?.id]);
  useEffect(() => {
    const palette = PALETTES[data.th] || PALETTES.g;
    const root = document.documentElement;
    document.documentElement.style.setProperty('--v51-green', palette[0]);
    document.documentElement.style.setProperty('--v51-green-dark', palette[1]);
    document.documentElement.style.setProperty('--v51-green-light', palette[2]);
    root.style.setProperty('--g', palette[0]); root.style.setProperty('--gd', palette[1]); root.style.setProperty('--gl', palette[2]);
  }, [data.th]);
  useEffect(() => {
    audioService.setRate(data.sl ? 0.65 : ([0.65, 0.8, 0.9][data.ps] ?? 0.9));
    audioService.setVolume(data.mute ? 0 : 1);
  }, [data.sl, data.ps, data.mute]);
  useEffect(() => {
    const root = document.documentElement;
    if (data.appearance === 'system') delete root.dataset.theme;
    else root.dataset.theme = data.appearance;
  }, [data.appearance]);

  function notify(message: string) { setToast(message); window.setTimeout(() => setToast(''), 2200); }
  function patch(value: Partial<V51State>) { setData((previous) => ({ ...previous, ...value })); }
  function saveName() {
    const nextName = safeName(nameDraft);
    if (!nextName) { setError('اكتب اسمًا صحيحًا أولًا.'); return; }
    patch({ name: nextName }); setError(''); setSheet(null); notify('تم حفظ الاسم بنجاح ✅');
  }
  function buy(item: typeof SHOP[number]) {
    const owned = data.own.includes(item.id);
    if ((item.kind === 'theme' || item.kind === 'avatar') && owned) {
      if (item.kind === 'theme' && 'theme' in item) patch({ th: item.theme });
      else if (item.kind === 'avatar' && 'avatar' in item) patch({ av: item.avatar });
      notify('تم تفعيل اختيارك ✨'); return;
    }
    if (data.coins < item.price) { notify('رصيدك غير كافٍ 🪙'); return; }
    if (item.kind === 'item') {
      if (item.id === 'hint') patch({ coins: data.coins - item.price, inv: { ...data.inv, hints: data.inv.hints + 3 } });
      else patch({ coins: data.coins - item.price, inv: { ...data.inv, shield: data.inv.shield + 1 } });
    } else if (item.kind === 'theme' && 'theme' in item) {
      patch({ coins: data.coins - item.price, own: [...data.own, item.id], th: item.theme });
    } else if (item.kind === 'avatar' && 'avatar' in item) {
      patch({ coins: data.coins - item.price, own: [...data.own, item.id], av: item.avatar });
    }
    notify('تم الشراء بنجاح 🎉');
  }
  async function resetProgress() {
    if (!resetConfirm) { setResetConfirm(true); return; }
    try { if (user?.id) await clearLessonProgress(user.id); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'تعذر حذف التقدم المتزامن.'); return; }
    window.dispatchEvent(new CustomEvent('lingivo:progress-reset'));
    patch({ xp: 0, coins: 20, streak: 0, last: '', sec: 0, p: 0, learned: [], read: [], rd2: [], dlg: [], stars: {}, days: [], today: 0, td: '', inv: { hints: 3, shield: 0 } });
    const keys = getLearnerStorageKeys(user?.id);
    if (user?.id) localStorage.removeItem('lingivo.lesson-progress.v1.user.' + user.id);
    else localStorage.removeItem('lingivo.lesson-progress.v1');
    try {
      const raw = JSON.parse(readScopedValue(localStorage, keys.activityLog, user?.id ? undefined : 'he_plus') || '{}');
      writeScopedValue(localStorage, keys.activityLog, JSON.stringify({ ...raw, log: {} }));
    } catch { /* Preserve unrelated learner data if the activity log is malformed. */ }
    setResetConfirm(false); setSheet(null); notify('تمت إعادة ضبط تقدم التعلم.');
  }
  function downloadBackup() {
    const payload = { version: 1, createdAt: new Date().toISOString(), he1: data };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'lingivo-profile-backup.json'; anchor.click(); URL.revokeObjectURL(url);
    notify('تم تجهيز النسخة الاحتياطية.');
  }
  async function importBackup(file?: File) {
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== 'object' || !('he1' in parsed)) throw new Error('ملف النسخة الاحتياطية غير صالح.');
      const incoming = (parsed as { he1: unknown }).he1;
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) throw new Error('بيانات النسخة الاحتياطية غير صالحة.');
      const raw = incoming as Record<string, unknown>;
      const next: V51State = { ...DEFAULT_STATE, ...raw, learned: strings(raw.learned), read: strings(raw.read), rd2: strings(raw.rd2), dlg: strings(raw.dlg), days: strings(raw.days), own: strings(raw.own), stars: objectNumbers(raw.stars) } as V51State;
      saveState(next, user?.id); setData(next); setSheet(null); notify('تم استيراد النسخة الاحتياطية.');
    } catch (cause) { setImportError(cause instanceof Error ? cause.message : 'تعذر استيراد النسخة الاحتياطية.'); }
  }
  async function deleteAccount() {
    if (!deleteAcknowledged) return;
    if (user && (!configured || confirmText.trim() !== 'حذف')) return;
    setBusy(true); setError('');
    try {
      if (user) {
        const client = getSupabaseClient();
        if (!client || !configured) throw new Error('خدمة الحسابات غير مهيأة.');
        const { error: deletionError } = await client.functions.invoke('delete-account', { method: 'POST', body: {} });
        if (deletionError) throw deletionError;
        await client.auth.signOut({ scope: 'local' });
      }
      const keys = getLearnerStorageKeys(user?.id);
      [keys.state, keys.profile, keys.activityLog, keys.preferences, user?.id ? 'lingivo.lesson-progress.v1.user.' + user.id : 'lingivo.lesson-progress.v1', ...(!user ? ['he1', LEGACY_PROFILE_KEY, 'he_plus', 'lingivo.user-settings.v1'] : [])].forEach((key) => localStorage.removeItem(key));
      window.location.assign('/?intro=1');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'تعذر حذف الحساب. حاول مرة أخرى.'); setBusy(false); }
  }
  const Stat = ({ emoji, value, label }: { emoji: string; value: string | number; label: string }) => (
    <div className="min-w-0 rounded-[15px] border border-white/[.035] bg-[#202327] px-1 py-2 text-center shadow-[0_2px_10px_rgba(0,0,0,.10)]"><div className="text-[21px] leading-tight">{emoji}</div><b className="mt-0.5 block text-lg font-black text-white">{value}</b><small className="mt-0.5 block text-[10px] text-white/55">{label}</small></div>
  );
  const Section = ({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) => (
    <section className="rounded-[18px] border border-white/[.025] bg-[#202327] p-3.5 shadow-[0_2px_12px_rgba(0,0,0,.10)]"><h3 className="mb-3 flex items-center justify-between gap-2 text-lg font-extrabold text-white">{title}{aside && <small className="text-sm font-semibold text-white/55">{aside}</small>}</h3>{children}</section>
  );
  return (
    <div dir="rtl" className="v51-profile-shell mx-auto min-h-full w-full max-w-[480px] space-y-2.5 px-3 pb-24 pt-2 text-white">
      <div className="flex flex-row-reverse items-center justify-between px-1 pt-1">
        <div className="flex flex-row-reverse gap-2">
          <button type="button" onClick={() => setSheet('notifications')} aria-label="الإشعارات" className="grid size-12 place-items-center rounded-2xl border border-white/5 bg-[#202327] text-white/90 shadow-lg transition hover:bg-white/10 active:scale-95"><Bell size={22} strokeWidth={2.2} aria-hidden="true" /></button>
          <button type="button" onClick={() => setSheet('shop')} aria-label="المتجر" className="grid size-12 place-items-center rounded-2xl border border-white/5 bg-[#202327] text-white/90 shadow-lg transition hover:bg-white/10 active:scale-95"><ShoppingBag size={22} strokeWidth={2.2} aria-hidden="true" /></button>
        </div>
        <button type="button" onClick={() => setSheet('settings')} aria-label="الإعدادات" className="grid size-12 place-items-center rounded-2xl border border-white/5 bg-[#202327] text-white/90 shadow-lg transition hover:bg-white/10 active:scale-95"><Settings size={22} strokeWidth={2.2} aria-hidden="true" /></button>
      </div>
      <section className="relative overflow-hidden rounded-[22px] border border-white/15 bg-[linear-gradient(115deg,#00c98a_0%,#168bdc_52%,#8050d1_100%)] p-3.5 shadow-[0_8px_24px_rgba(30,123,255,.18)]">
        <div aria-hidden="true" className="pointer-events-none absolute -left-10 -top-12 size-40 rounded-full bg-white/15 blur-3xl" /><div aria-hidden="true" className="pointer-events-none absolute -bottom-16 right-1/3 size-44 rounded-full bg-cyan-200/15 blur-3xl" /><div aria-hidden="true" className="pointer-events-none absolute -right-12 top-1/3 size-32 rounded-full bg-violet-300/20 blur-3xl" />
        <div className="relative flex min-h-[96px] flex-row-reverse items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[25px] font-black leading-tight">{data.name || user?.user_metadata.display_name || user?.email?.split('@')[0] || 'متعلم Lingivo'}</h2>
            <p className="mt-1 text-white/85">{level < 3 ? '🥉 برونزي' : level < 6 ? '🥈 فضي' : level < 10 ? '🥇 ذهبي' : '💎 ماسي'}</p>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/30"><i className="block h-full rounded-full bg-white transition-all duration-500" style={{ width: (levelXp / 2) + '%' }} /></div>
            <p className="mt-1.5 text-xs text-white/90">{200 - levelXp} XP للمستوى {level + 1}</p>
            <span className="mt-2 inline-flex rounded-full bg-white/20 px-2.5 py-1 text-xs font-bold">🎓 مستوى اللغة {languageLevel(unit)}</span>
          </div>
          <div className="relative grid size-[76px] shrink-0 place-items-center rounded-full text-[36px] shadow-[0_8px_18px_rgba(15,23,42,.16)]" style={{ background: 'conic-gradient(#ffd23a ' + Math.round(levelXp / 2) + '%,rgba(255,255,255,.25) 0)' }}><span className="grid size-[64px] place-items-center rounded-full bg-white/95">{data.av}</span><b className="absolute -bottom-2 rounded-[10px] bg-amber-300 px-3 py-0.5 text-[13px] font-extrabold text-[#4a2f00] shadow">Lv {level}</b></div>
        </div>
      </section>
      <div dir="ltr" className="grid grid-cols-3 gap-2">
        <Stat emoji="🔥" value={data.streak} label="يوم متتالٍ" /><Stat emoji="⚡" value={data.xp} label="XP" /><Stat emoji="📚" value={data.learned.length} label="كلمة" />
        <Stat emoji="🪙" value={data.coins} label="عملة" /><Stat emoji="🏅" value={Math.min(data.p, totalLessons)} label="درس مكتمل" /><Stat emoji="⏱️" value={fmtMinutes(Math.round(data.sec / 60))} label="وقت الدراسة" />
      </div>
      <Section title="🧭 رحلتك في المقرر" aside={coursePercent + '%'}>
        <div className="h-3 overflow-hidden rounded-full bg-white/10"><i className="block h-full rounded-full bg-emerald-400 transition-all" style={{ width: coursePercent + '%' }} /></div>
        <p className="my-3 text-sm text-white/55">الوحدة {unit + 1} من 25 · {languageLevel(unit)} · تقدمك محفوظ على هذا الجهاز</p>
        <button type="button" onClick={() => navigate('home')} className="w-full rounded-full bg-emerald-500 py-3 font-black text-white shadow-[0_4px_0_#00a66e]">▶ تابع التعلّم</button>
      </Section>
      <Section title="🎯 الهدف اليومي" aside={data.today + '/' + goal + ' XP'}>
        <div className="h-3 overflow-hidden rounded-full bg-white/10"><i className="block h-full rounded-full bg-amber-400 transition-all" style={{ width: dailyPercent + '%' }} /></div>
        <p className="mt-2 text-xs text-white/50">{dailyPercent >= 100 ? '🎉 حققت هدفك اليومي!' : 'باقي ' + Math.max(0, goal - data.today) + ' XP لإكمال هدفك.'}</p>
      </Section>
      <Section title="📈 نشاطك آخر 7 أيام" aside={weekXp + ' XP · ' + activeDays + '/7 أيام'}>
        <div className="flex h-32 items-end justify-between gap-2 pt-2">{week.map((day, index) => <div key={index} className="flex h-full flex-1 flex-col items-center justify-end gap-2"><b className="text-[11px] text-white/60">{day.xp || ''}</b><i className={'w-full max-w-8 rounded-t-xl transition-all ' + (day.today ? 'bg-emerald-400' : 'bg-sky-500')} style={{ height: day.xp ? Math.max(8, day.xp / maxWeekXp * 78) + '%' : '5%' }} /><small className="text-xs text-white/60">{day.label}{day.active ? ' 🔥' : ''}</small></div>)}</div>
      </Section>
      <Section title="📚 إتقان المفردات" aside={data.learned.length + '/' + totalWords}>
        {hasMasteryData ? mastery.map((item) => <div key={item.title} className="mb-3 last:mb-0"><div className="mb-1 flex justify-between text-sm"><b>{item.title}</b><small className="text-white/55">{item.count}/{item.total} كلمة</small></div><div className="h-2 overflow-hidden rounded-full bg-white/10"><i className="block h-full rounded-full" style={{ width: item.total ? item.count / item.total * 100 + '%' : '0%', background: item.color }} /></div></div>) : <p className="text-sm text-white/50">لا تتوفر بيانات مفردات كافية لقياس الإتقان بعد.</p>}
      </Section>
      <Section title="🏆 إنجازاتك">
        <div className="grid grid-cols-2 gap-2 text-center">
          {[
            ['🔥', 'أطول سلسلة', data.streak + ' يوم'], ['📅', 'أيام النشاط', data.days.length], ['📖', 'قصص قرأتها', data.read.length],
            ['💬', 'حوارات', data.dlg.length], ['🃏', 'بطاقات راجعتها', Object.values(log).reduce((sum, item) => sum + num(item.cards), 0)],
            ['⭐', 'نجوم الدروس', Object.values(data.stars).reduce((sum, value) => sum + value, 0)],
          ].map(([emoji, title, value]) => <div key={String(title)} className="rounded-2xl bg-white/5 p-3"><span className="text-xl">{emoji}</span><b className="my-1 block text-lg">{value}</b><small className="text-[11px] text-white/50">{title}</small></div>)}
        </div>
      </Section>
      <button type="button" onClick={() => setSheet('premium')} className="w-full rounded-[22px] bg-gradient-to-r from-amber-300 via-orange-400 to-pink-500 p-4 text-right text-slate-900 shadow-lg"><b className="block text-lg">👑 جرّب بريميوم مجانًا 7 أيام</b><small>XP أكثر 50% · تلميحات غير محدودة · قصص حصرية · هدية 100 🪙</small></button>
      <Section title="🎖️ الشارات" aside={unlockedBadges + '/' + badges.length}>
        <div className="grid grid-cols-3 gap-3">{badges.map((badge) => <div key={badge.title} className={'rounded-2xl bg-white/5 p-2 text-center ' + (badge.unlocked ? '' : 'opacity-35 grayscale')}><span className="block text-3xl">{badge.emoji}</span><small className="mt-1 block text-[11px]">{badge.title}</small></div>)}</div>
        <p className="mt-3 rounded-xl bg-white/5 p-3 text-sm text-white/65">{nextBadge ? '🔓 الشارة التالية: ' + nextBadge.emoji + ' ' + nextBadge.title : '🎉 جمعت كل الشارات!'}</p>
      </Section>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => { const message = '🎓 أنا ' + data.name + ' على Lingivo!\\n📚 ' + data.learned.length + ' كلمة · ⚡ ' + data.xp + ' XP · 🔥 ' + data.streak + ' يوم متتالٍ'; if (navigator.share) void navigator.share({ text: message }).catch(() => undefined); else void navigator.clipboard?.writeText(message).then(() => notify('تم نسخ تقدمك للمشاركة.')); }} className="rounded-2xl bg-[#202327] p-4 font-bold">📤 شارك تقدّمك</button>
        <button type="button" onClick={() => { setNameDraft(data.name); setSheet('name'); }} className="rounded-2xl bg-[#202327] p-4 font-bold">✏️ تغيير الاسم</button>
        <button type="button" onClick={() => setSheet('shop')} className="rounded-2xl bg-[#202327] p-4 font-bold">🎭 تغيير الصورة</button>
        <button type="button" onClick={() => setSheet('course')} className="rounded-2xl bg-[#202327] p-4 font-bold">📘 المقرر كاملًا</button>
      </div>

      {sheet && <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 backdrop-blur-[2px]" onClick={(event) => { if (event.target === event.currentTarget) { setSheet(null); setError(''); setResetConfirm(false); } }}>
        <section className="relative max-h-[88dvh] w-full max-w-[480px] overflow-y-auto overscroll-contain rounded-t-[25px] border border-white/10 bg-[#15171a] px-4 pb-[calc(22px+env(safe-area-inset-bottom))] pt-5 text-white shadow-2xl" dir="rtl">
          <div className="mx-auto mb-5 h-1.5 w-20 rounded-full bg-white/20" />
          <button type="button" onClick={() => { setSheet(null); setError(''); setResetConfirm(false); }} aria-label="إغلاق" className="absolute left-5 top-5 grid size-11 place-items-center rounded-2xl border-2 border-white/10 bg-[#202327] text-white transition hover:bg-white/10 active:scale-95"><X size={25} strokeWidth={2.5} aria-hidden="true" /></button>
          <h2 className="mb-5 text-center text-xl font-black">{sheet === 'settings' ? 'الإعدادات' : sheet === 'shop' ? 'المتجر' : sheet === 'notifications' ? 'الإشعارات' : sheet === 'name' ? 'اسمك' : sheet === 'account' ? 'إدارة الحساب' : sheet === 'goal' ? 'الهدف اليومي' : sheet === 'course' ? 'المقرر الرئيسي' : sheet === 'premium' ? 'بريميوم' : sheet === 'language' ? 'اختيار اللغة' : sheet === 'logout' ? 'تسجيل الخروج' : sheet === 'delete' ? 'حذف الحساب نهائيًا' : sheet === 'appearance' ? 'تبديل المظهر' : 'إعادة ضبط التقدم'}</h2>
          {sheet === 'settings' && <div className="space-y-3">
            <div className="mb-4 flex items-center gap-4 rounded-[24px] border border-emerald-300/10 bg-[linear-gradient(115deg,rgba(0,214,143,.18),rgba(30,123,255,.10)_52%,#25282c)] p-4 shadow-inner">
              <span className="grid size-20 shrink-0 place-items-center rounded-full bg-pink-700 text-4xl">{data.av}</span>
              <div className="min-w-0 flex-1"><b className="block truncate text-xl">{data.name || 'متعلم Lingivo'}</b><p className="truncate text-sm text-white/50">{user?.email || 'حساب ضيف · التقدم على هذا الجهاز فقط'}</p></div>
              <button type="button" onClick={() => { setNameDraft(data.name); setSheet('name'); }} className="rounded-xl bg-white/10 px-3 py-2 text-sm font-bold">تعديل</button>
            </div>
            <button type="button" onClick={() => setSheet('account')} className="setting-row"><UserRound className="setting-icon text-sky-400" aria-hidden="true" /> إدارة الحساب والنسخ الاحتياطي</button>
            <button type="button" onClick={() => setSheet('logout')} className="setting-row text-rose-300"><LogOut className="setting-icon" aria-hidden="true" /> تسجيل الخروج</button>
            <button type="button" onClick={() => setSheet('language')} className="setting-row"><Globe2 className="setting-icon text-sky-400" aria-hidden="true" /> اللغة: {({ ar: 'العربية', en: 'English', fr: 'Français', es: 'Español', tr: 'Türkçe' } as Record<string, string>)[language]}</button>
            <button type="button" onClick={() => { setNameDraft(data.name); setSheet('name'); }} className="setting-row"><Pencil className="setting-icon text-amber-300" aria-hidden="true" /> تغيير الاسم</button>
            <button type="button" onClick={() => setSheet('goal')} className="setting-row"><Target className="setting-icon text-rose-400" aria-hidden="true" /> الهدف اليومي: {goal} XP</button>
            <button type="button" onClick={() => patch({ ps: (data.ps + 1) % 3 })} className="setting-row"><Timer className="setting-icon text-sky-300" aria-hidden="true" /> إيقاع الدروس والاستماع: {['🐢 بطيء', '🚶 متوسط', '🏃 عادي'][data.ps]}</button>
            <button type="button" onClick={() => patch({ sl: !data.sl })} className="setting-row"><Gauge className="setting-icon text-lime-300" aria-hidden="true" /> سرعة النطق: {data.sl ? 'بطيء' : 'عادي'}</button>
            <button type="button" onClick={() => patch({ mute: !data.mute })} className="setting-row">{data.mute ? <VolumeX className="setting-icon text-slate-400" aria-hidden="true" /> : <Volume2 className="setting-icon text-cyan-300" aria-hidden="true" />} {data.mute ? 'الصوت: متوقف' : 'الصوت: يعمل'}</button>
            <button type="button" onClick={() => setSheet('appearance')} className="setting-row"><Moon className="setting-icon text-violet-300" aria-hidden="true" /> تبديل المظهر: {data.appearance === 'system' ? 'تلقائي' : data.appearance === 'dark' ? 'داكن' : 'فاتح'}</button>
            <button type="button" onClick={() => { setResetConfirm(false); setSheet('reset'); }} className="setting-row"><RotateCcw className="setting-icon text-amber-300" aria-hidden="true" /> إعادة ضبط التقدم</button>
            <button type="button" onClick={() => { setDeleteAcknowledged(false); setConfirmText(''); setError(''); setSheet('delete'); }} className="setting-row text-rose-300"><Trash2 className="setting-icon" aria-hidden="true" /> حذف الحساب نهائيًا</button>
            <button type="button" onClick={() => setSheet(null)} className="mt-4 w-full rounded-full bg-emerald-500 py-4 text-xl font-black shadow-[0_5px_0_#009b68]">إغلاق</button>
          </div>}
          {sheet === 'language' && <div className="mx-auto flex max-w-[390px] flex-col items-center gap-4 pb-2 pt-1 text-center">
            <span aria-hidden="true" className="grid size-[76px] place-items-center rounded-full bg-white/[0.04] text-[58px] leading-none">🌍</span>
            <div className="space-y-1">
              <h3 className="text-[22px] font-black text-white">ما هي لغتك الأم؟</h3>
              <p className="text-sm text-white/45">ستظهر لغة التطبيق بلغتك</p>
            </div>
            <div className="w-full space-y-2.5">
              {[
                { code: 'ar', flag: '🇪🇬', nativeName: 'العربية', englishName: 'Arabic', country: 'مصر' },
                { code: 'en', flag: '🇬🇧', nativeName: 'English', englishName: 'English', country: 'المملكة المتحدة' },
                { code: 'fr', flag: '🇫🇷', nativeName: 'Français', englishName: 'French', country: 'فرنسا' },
                { code: 'es', flag: '🇪🇸', nativeName: 'Español', englishName: 'Spanish', country: 'إسبانيا' },
                { code: 'tr', flag: '🇹🇷', nativeName: 'Türkçe', englishName: 'Turkish', country: 'تركيا' },
              ].map(({ code, flag, nativeName, englishName, country }) => <button key={code} type="button" aria-pressed={language === code} onClick={() => {
                setLanguage(code);
                localStorage.setItem('hx_lang', code);
                document.documentElement.lang = code;
                document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
                window.dispatchEvent(new CustomEvent('lingivo:language-changed', { detail: { language: code } }));
                setSheet('settings');
                notify('تم حفظ اختيار اللغة.');
              }} className={'flex min-h-[66px] w-full items-center gap-3 rounded-[17px] border px-4 py-2.5 text-left transition-colors active:scale-[.99] ' + (language === code ? 'border-violet-500 bg-[#24202e] shadow-[0_0_0_1px_rgba(139,92,246,.2)]' : 'border-white/[0.06] bg-[#202327] hover:bg-[#272b30]')}>
                <span className="grid size-10 shrink-0 place-items-center text-[27px]">{flag}</span>
                <span className="min-w-0 flex-1"><b className="block text-[15px] font-extrabold text-white">{nativeName}</b><small className="mt-0.5 block text-[11px] text-white/45">{englishName} · {country}</small></span>
                {language === code ? <Check className="shrink-0 text-violet-300" size={20} aria-label="اللغة المختارة" /> : null}
              </button>)}
            </div>
          </div>}
          {sheet === 'logout' && <div className="space-y-4 text-center">
            <span className="text-5xl">🚪</span><p className="leading-7 text-white/65">{user ? 'سيتم إنهاء جلسة حسابك والعودة إلى شاشة تسجيل الدخول. سيبقى تقدمك المحفوظ في حسابك.' : 'أنت تستخدم التطبيق كضيف. ستعود إلى شاشة الحساب ويمكنك تسجيل الدخول أو المتابعة كضيف مرة أخرى.'}</p>
            {error && <p role="alert" className="rounded-xl bg-rose-950/50 p-3 text-sm text-rose-300">{error}</p>}
            <button type="button" disabled={busy} onClick={async () => {
              setBusy(true); setError('');
              try { if (user) await signOut(); setSheet(null); navigate('account'); }
              catch (cause) { setError(cause instanceof Error ? cause.message : 'تعذر تسجيل الخروج.'); }
              finally { setBusy(false); }
            }} className="w-full rounded-full bg-rose-700 py-4 font-black text-white disabled:opacity-50">{busy ? 'جارٍ تسجيل الخروج…' : '🚪 تأكيد تسجيل الخروج'}</button>
            <button type="button" onClick={() => setSheet('settings')} className="w-full rounded-full bg-[#292d32] py-3 font-bold">إلغاء</button>
          </div>}
          {sheet === 'delete' && <div className="space-y-5">
            <div className="text-center"><span className="text-5xl">⚠️</span><p className="mt-4 text-lg leading-8 text-white/65">سيتم حذف حسابك وكل تقدمك وإعداداتك من هذا الجهاز. {user ? 'وسيُحذف حساب تسجيل الدخول نهائيًا من الخدمة.' : 'وسيتم مسح بيانات الضيف المحلية.'} لا يمكن التراجع عن ذلك.</p><p className="mt-2 text-white/50">بعد الحذف سيعود التطبيق كأنك تفتحه لأول مرة.</p></div>
            <label className="flex cursor-pointer items-center justify-end gap-3 rounded-2xl bg-[#202327] p-4 text-lg"><span>أفهم أن الحذف نهائي</span><input type="checkbox" checked={deleteAcknowledged} onChange={(event) => setDeleteAcknowledged(event.target.checked)} className="size-6 accent-rose-500" /></label>
            {user && <input value={confirmText} onChange={(event) => setConfirmText(event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#202327] px-4 py-3 text-white outline-none focus:border-rose-400" placeholder="اكتب «حذف» للتأكيد" autoComplete="off" />}
            {error && <p role="alert" className="rounded-xl bg-rose-950/50 p-3 text-sm text-rose-300">{error}</p>}
            <button type="button" onClick={() => void deleteAccount()} disabled={busy || !deleteAcknowledged || (Boolean(user) && (!configured || confirmText.trim() !== 'حذف'))} className="w-full rounded-[24px] bg-[#8f393b] py-5 text-xl font-black text-white shadow-[0_5px_0_#652729] disabled:opacity-40">{busy ? 'جارٍ حذف الحساب…' : '🗑️ حذف نهائيًا'}</button>
            <button type="button" onClick={downloadBackup} className="w-full rounded-[24px] border border-white/10 bg-[#202327] py-4 text-lg font-black">💾 نسخة احتياطية قبل الحذف</button>
            <button type="button" onClick={() => { setSheet('account'); setDeleteAcknowledged(false); }} className="w-full rounded-[24px] border border-white/10 bg-[#202327] py-4 text-lg font-black">إلغاء</button>
          </div>}
          {sheet === 'appearance' && <div className="space-y-3">
            {[
              ['system', 'تلقائي', 'حسب إعدادات الجهاز'],
              ['dark', 'داكن', 'مظهر مريح في الإضاءة المنخفضة'],
              ['light', 'فاتح', 'مظهر واضح ومشرق'],
            ].map(([value, label, detail]) => <button key={value} type="button" onClick={() => { patch({ appearance: value as V51State['appearance'] }); setSheet('settings'); }} className={'w-full rounded-2xl border p-4 text-right ' + (data.appearance === value ? 'border-emerald-400 bg-emerald-950/50' : 'border-white/10 bg-[#202327]')}><b>{label}</b><small className="mt-1 block text-white/45">{detail}</small></button>)}
          </div>}
          {sheet === 'shop' && <div className="space-y-5">
            <div className="rounded-[22px] border border-white/5 bg-[#202327] p-4">
              <div className="flex items-center justify-between"><h3 className="text-xl font-black">🛍️ المتجر</h3><span className="rounded-full bg-emerald-950 px-3 py-2 text-sm font-extrabold text-emerald-200">🪙 {data.coins}</span></div>
              <p className="mt-2 text-sm text-white/55">رصيدك ومخزونك: 💡 {data.inv.hints} تلميحات · 🛡️ {data.inv.shield} دروع</p>
            </div>
            {([
              { kind: 'item', title: '🧰 عناصر مساعدة', note: 'أدوات تساعدك أثناء التعلّم.' },
              { kind: 'theme', title: '🎨 مظاهر التطبيق', note: 'اختر اللون الذي يناسبك.' },
              { kind: 'avatar', title: '🎭 الصور الرمزية', note: 'خصص شكل ملفك الشخصي.' },
            ] as const).map((group) => <section key={group.kind} className="space-y-2">
              <div className="px-1"><h3 className="font-extrabold">{group.title}</h3><p className="mt-1 text-xs text-white/45">{group.note}</p></div>
              {SHOP.filter((item) => item.kind === group.kind).map((item) => {
                const owned = data.own.includes(item.id);
                const active = (item.kind === 'theme' && 'theme' in item && item.theme === data.th) || (item.kind === 'avatar' && 'avatar' in item && item.avatar === data.av);
                return <button key={item.id} type="button" onClick={() => buy(item)} className="flex min-h-[72px] w-full items-center gap-3 rounded-[20px] border border-white/[.035] bg-[#202327] px-4 py-3 text-right transition hover:border-white/10 hover:bg-[#252a2f] active:scale-[.99]">
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/[.045] text-[30px]">{item.emoji}</span>
                  <span className="min-w-0 flex-1"><b className="block text-base">{item.name}</b><small className="mt-1 block text-xs leading-5 text-white/50">{item.detail}</small></span>
                  <span className={'min-w-[72px] rounded-full px-3 py-2 text-center text-xs font-extrabold ' + (owned && active ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-950 text-white')}>{owned ? active ? '✓ مفعّل' : 'تفعيل' : item.price + ' 🪙'}</span>
                </button>;
              })}
            </section>)}
            <button type="button" onClick={() => setSheet(null)} className="w-full rounded-full bg-emerald-500 py-4 font-black shadow-[0_4px_0_#009b68]">إغلاق المتجر</button>
          </div>}
          {sheet === 'notifications' && <div className="py-8 text-center"><span className="text-5xl">🔔</span><h3 className="mt-5 text-xl font-black">الإشعارات</h3><p className="mt-2 text-white/50">لا توجد إشعارات جديدة.</p><button type="button" onClick={() => setSheet(null)} className="mt-7 w-full rounded-full bg-emerald-500 py-4 font-black">إغلاق</button></div>}
          {sheet === 'name' && <div className="space-y-4"><label className="block font-bold">اسمك<input value={nameDraft} maxLength={14} onChange={(event) => setNameDraft(event.target.value)} className="mt-3 w-full rounded-2xl border border-white/10 bg-[#202327] px-4 py-4 text-white outline-none focus:border-emerald-400" placeholder="اكتب اسمك" /></label>{error && <p role="alert" className="text-sm text-rose-300">{error}</p>}<button type="button" onClick={saveName} className="w-full rounded-full bg-emerald-500 py-4 font-black">حفظ</button></div>}
          {sheet === 'goal' && <div className="space-y-3">{[[30, 'خفيف', '5 دقائق'], [50, 'عادي', '10 دقائق'], [100, 'جاد', '20 دقيقة'], [150, 'مكثّف', '30 دقيقة']].map(([value, title, detail]) => <button key={value} type="button" onClick={() => { patch({ goal: Number(value) }); setSheet(null); notify('تم تحديث هدفك اليومي.'); }} className={'flex w-full items-center justify-between rounded-2xl border p-4 text-right ' + (goal === value ? 'border-emerald-400 bg-emerald-950/50' : 'border-white/10 bg-[#202327]')}><b>{title}</b><span className="text-white/55">{detail} · {value} XP</span></button>)}</div>}
          {sheet === 'account' && <div className="space-y-3"><div className="rounded-2xl bg-[#202327] p-4"><b className="block">{data.name || 'متعلم Lingivo'}</b><small className="text-white/50">{user?.email || 'حساب ضيف · هذا الجهاز فقط'}</small></div>{user && <button type="button" onClick={() => { setSheet(null); navigate('account'); }} className="setting-row">🔒 تغيير كلمة المرور وإدارة بيانات الدخول</button>}{!user && <button type="button" onClick={() => { setSheet(null); navigate('account'); }} className="setting-row">🔑 لدي حساب — تسجيل الدخول</button>}<button type="button" onClick={downloadBackup} className="setting-row">💾 تصدير نسخة احتياطية JSON</button><label className="setting-row cursor-pointer">📥 استيراد نسخة احتياطية<input type="file" accept="application/json,.json" className="hidden" onChange={(event) => void importBackup(event.target.files?.[0])} /></label><button type="button" onClick={() => { setDeleteAcknowledged(false); setConfirmText(''); setSheet('delete'); }} className="setting-row text-rose-300">🗑️ حذف الحساب نهائيًا</button>{importError && <p role="alert" className="text-sm text-rose-300">{importError}</p>}<p className="text-xs leading-6 text-white/40">النسخ الاحتياطي ملف JSON محلي يمكنك الاحتفاظ به واستعادته على هذا الجهاز.</p></div>}
          {sheet === 'course' && <div className="space-y-3">
            <p className="text-sm text-white/55">المقرر الرئيسي · إطار CEFR · تقدمك الحالي {coursePercent}%</p>
            {units.length ? units.map((node, index) => {
              const completed = Math.max(0, Math.min(3, data.p - index * 3));
              const unlocked = index <= unit;
              return <button key={node.unit.id} type="button" onClick={() => { setSheet(null); navigate('lessons', { unitId: node.unit.id }); }} className="flex w-full items-center gap-3 rounded-2xl bg-[#202327] p-4 text-right">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10 font-black">{unlocked ? completed === 3 ? '✓' : index + 1 : '🔒'}</span>
                <span className="min-w-0 flex-1"><b className="block">{node.unit.title}</b><small className="text-white/50">{node.unit.level} · {node.lessons.length} دروس</small></span>
                <span className="text-xs text-white/45">{completed}/3</span>
              </button>;
            }) : <p className="rounded-xl bg-[#202327] p-4 text-white/50">جارٍ تحميل وحدات المقرر…</p>}
          </div>}
          {sheet === 'premium' && <div className="space-y-4 text-center">
            <span className="block text-6xl">👑</span><h3 className="text-xl font-black">تعلّم أسرع واكسب أكثر</h3>
            <div className="grid grid-cols-2 gap-2 text-sm">
              {['⚡ XP أكثر 50%', '💡 تلميحات غير محدودة', '📚 قصص حصرية', '🎁 هدية 100 🪙', '🎨 المظهر الذهبي', '⭐ مزايا بريميوم'].map((feature) => <div key={feature} className="rounded-2xl bg-[#202327] p-3">{feature}</div>)}
            </div>
            {data.pru > Date.now() ? <p className="rounded-xl bg-emerald-950 p-3 text-emerald-200">أنت عضو بريميوم! متبقٍ {Math.max(1, Math.ceil((data.pru - Date.now()) / 86400000))} يوم من التجربة.</p> : <>
              <div className="grid grid-cols-3 gap-2">{[['شهري', '$4.99', '/شهر'], ['سنوي', '$29.99', 'وفّر 50%'], ['مدى الحياة', '$79', 'مرة واحدة']].map((plan) => <div key={plan[0]} className="rounded-2xl border border-white/10 bg-[#202327] p-3"><b className="block">{plan[0]}</b><strong className="my-2 block text-lg">{plan[1]}</strong><small className="text-white/45">{plan[2]}</small></div>)}</div>
              <button type="button" onClick={() => { patch({ pru: Date.now() + 7 * 86400000, coins: data.coins + 100, th: 'y', own: [...new Set([...data.own, 'th_y'])] }); setSheet(null); notify('بدأت تجربتك المجانية لمدة 7 أيام +100 عملة 🎁'); }} className="w-full rounded-full bg-amber-400 py-4 font-black text-amber-950 shadow-[0_4px_0_#c98200]">🎁 ابدأ تجربة مجانية 7 أيام</button>
              <p className="text-xs text-white/40">نسخة تجريبية محلية: لا يوجد دفع حقيقي أو اشتراك مالي.</p>
            </>}
          </div>}
          {sheet === 'reset' && <div className="space-y-4 text-center"><span className="text-5xl">🗑️</span><p className="leading-7 text-white/65">{resetConfirm ? 'اضغط مرة ثانية لتأكيد إعادة ضبط تقدمك. سيبقى اسمك ومظهرك، لكن ستُمسح نقاطك ودروسك وإنجازاتك.' : 'سيتم مسح نقاط XP والمواظبة والتقدم والكلمات والإنجازات المحلية. لن يمكن التراجع.'}</p><button type="button" onClick={resetProgress} className="w-full rounded-full bg-rose-600 py-4 font-black">{resetConfirm ? 'نعم، أعد ضبط التقدم' : 'متابعة إعادة الضبط'}</button><button type="button" onClick={() => { setSheet(null); setResetConfirm(false); }} className="w-full rounded-full bg-[#292d32] py-3 font-bold">إلغاء</button></div>}
        </section>
      </div>}
      {toast && <div role="status" className="fixed bottom-24 left-1/2 z-[120] -translate-x-1/2 rounded-2xl bg-[#25282c] px-5 py-3 font-bold text-white shadow-xl">{toast}</div>}
      <style>{'.v51-profile-shell{background:#15171a}.setting-row{display:flex;min-height:46px;width:100%;align-items:center;justify-content:flex-start;gap:10px;border:1px solid rgba(255,255,255,.025);border-radius:16px;background:#202327;padding:10px 14px;text-align:right;font-size:14px;font-weight:600;color:#f4f4f5;transition:transform .12s,background .18s,border-color .18s}.setting-row:hover{background:#252a2f;border-color:rgba(255,255,255,.08)}.setting-row:active{transform:scale(.99)}.setting-icon{width:21px;height:21px;flex:none;stroke-width:2.1}@media(prefers-reduced-motion:reduce){.setting-row{transition:none}}'}</style>
    </div>
  );
}
