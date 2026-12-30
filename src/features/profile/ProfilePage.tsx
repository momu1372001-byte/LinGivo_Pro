import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { getSupabaseClient } from '@/services/supabase/client';

const PROFILE_KEY = 'lingivo.user-profile.v1';

function readProfile() {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return { displayName: '', dailyGoal: '15' };
    const item = value as Record<string, unknown>;
    return {
      displayName: typeof item.displayName === 'string' ? item.displayName : '',
      dailyGoal: typeof item.dailyGoal === 'string' ? item.dailyGoal : '15',
    };
  } catch { return { displayName: '', dailyGoal: '15' }; }
}

export function ProfilePage() {
  const { user, configured } = useAuth();
  const [profile, setProfile] = useState(readProfile);
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  function saveProfile() {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
      setMessage('تم حفظ الملف الشخصي على هذا الجهاز.');
      setError('');
    } catch {
      setError('تعذر حفظ التغييرات على هذا الجهاز.');
    }
  }

  async function deleteAccount() {
    if (!user || confirmText.trim() !== 'حذف') return;
    if (!window.confirm('تحذير أخير: سيتم حذف الحساب نهائيًا وجميع بياناته السحابية. لا يمكن التراجع. هل تريد المتابعة؟')) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const client = getSupabaseClient();
      if (!client) throw new Error('خدمة الحسابات غير مهيأة.');
      const { error: deletionError } = await client.functions.invoke('delete-account', { method: 'POST', body: {} });
      if (deletionError) throw deletionError;
      const localKeys = [
        'he1',
        'lingivo.user-profile.v1',
        'lingivo.user-settings.v1',
        'lingivo.vocabulary-favorites.v1',
        'lingivo.vocabulary-review.v1',
        'lingivo.lesson-progress.v1',
        `lingivo.lesson-progress.v1.user.${user.id}`,
        'v51-profile',
      ];
      localKeys.forEach((key) => localStorage.removeItem(key));
      await client.auth.signOut({ scope: 'local' });
      window.location.assign('/');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تعذر حذف الحساب. حاول مرة أخرى.');
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5" dir="rtl">
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div><p className="text-xs font-bold text-indigo-600">حسابي</p><h2 className="mt-1 text-xl font-black text-slate-900">الملف الشخصي</h2></div>
        <label className="block text-sm font-semibold text-slate-800">اسم العرض
          <input value={profile.displayName} onChange={(event) => setProfile((p) => ({ ...p, displayName: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3" placeholder="اكتب اسمك" />
        </label>
        <label className="block text-sm font-semibold text-slate-800">هدف التعلم اليومي
          <select value={profile.dailyGoal} onChange={(event) => setProfile((p) => ({ ...p, dailyGoal: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3">
            <option value="5">5 دقائق</option><option value="10">10 دقائق</option><option value="15">15 دقيقة</option><option value="20">20 دقيقة</option><option value="30">30 دقيقة</option>
          </select>
        </label>
        <button type="button" onClick={saveProfile} className="rounded-xl bg-indigo-600 px-5 py-3 font-bold text-white">حفظ الملف الشخصي</button>
      </section>

      {user && configured && <section className="space-y-3 rounded-2xl border border-rose-200 bg-white p-5">
        <div><p className="text-xs font-bold text-rose-600">منطقة حساسة</p><h3 className="mt-1 text-lg font-black text-slate-900">حذف الحساب نهائيًا</h3></div>
        <p className="text-sm leading-7 text-slate-600">سيؤدي هذا الإجراء إلى حذف حساب تسجيل الدخول وبياناته المرتبطة في قاعدة البيانات نهائيًا. لا يمكن استعادة الحساب بعد الحذف. بيانات التطبيق المحلية على هذا الجهاز ستُمسح أيضًا.</p>
        <p className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-800" dir="ltr">{user.email}</p>
        <label className="block text-sm font-semibold text-slate-800">للتأكيد، اكتب كلمة «حذف» في الحقل التالي.
          <input value={confirmText} onChange={(event) => setConfirmText(event.target.value)} className="mt-2 w-full rounded-xl border border-rose-200 px-3 py-3" placeholder="اكتب: حذف" autoComplete="off" />
        </label>
        {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
        <button type="button" disabled={busy || confirmText.trim() !== 'حذف'} onClick={() => void deleteAccount()} className="w-full rounded-xl bg-rose-600 px-5 py-3 font-black text-white disabled:cursor-not-allowed disabled:opacity-40">
          {busy ? 'جارٍ حذف الحساب…' : 'حذف حسابي نهائيًا'}
        </button>
      </section>}

      {!user && <p className="rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">أنت تستخدم التطبيق كضيف. حذف الحساب السحابي متاح بعد تسجيل الدخول، ويمكنك مسح بيانات الضيف من إعدادات المتصفح.</p>}
      {user && !configured && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">خدمة الحسابات غير مهيأة؛ لا يمكن تنفيذ حذف الحساب حاليًا.</p>}
      {error && !user && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    </div>
  );
}
