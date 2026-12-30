import { useState, type FormEvent } from 'react';
import { useAuth } from './AuthProvider';

type AuthMode = 'choice' | 'signin' | 'signup' | 'recovery';

function friendlyError(error: unknown) {
  if (!(error instanceof Error)) return 'حدث خطأ غير متوقع. حاول مرة أخرى.';
  const message = error.message.toLowerCase();
  if (message.includes('invalid login credentials')) return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  if (message.includes('user already registered')) return 'هذا البريد مسجل بالفعل. حاول تسجيل الدخول.';
  if (message.includes('password should be at least')) return 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.';
  if (message.includes('email not confirmed')) return 'يرجى تأكيد بريدك الإلكتروني أولًا من رسالة التفعيل.';
  return error.message;
}

export function AuthPage({ onBack }: { onBack: () => void }) {
  const { configured, loading, user, passwordRecovery, signIn, signUp, signOut, sendPasswordReset, updatePassword } = useAuth();
  const [mode, setMode] = useState<AuthMode>('choice');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    setError('');
    try {
      if (user && passwordRecovery) {
        if (newPassword.length < 6) throw new Error('يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.');
        await updatePassword(newPassword);
        setNewPassword('');
        setMessage('تم تحديث كلمة المرور بنجاح.');
      } else if (mode === 'signin') {
        await signIn(email, password);
        setMessage('تم تسجيل الدخول بنجاح.');
      } else if (mode === 'signup') {
        if (password.length < 6) throw new Error('يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.');
        const result = await signUp(email, password, displayName);
        setMessage(result.confirmationRequired
          ? 'تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيده قبل تسجيل الدخول.'
          : 'تم إنشاء الحساب وتسجيل الدخول بنجاح.');
      } else {
        await sendPasswordReset(email);
        setMessage('إذا كان البريد مسجلًا، فستصلك رسالة تحتوي على رابط إعادة تعيين كلمة المرور.');
      }
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    setBusy(true);
    setError('');
    try {
      await signOut();
      setMessage('تم تسجيل الخروج.');
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-xl space-y-5" dir="rtl">
      <button type="button" onClick={onBack} className="text-sm font-semibold text-indigo-700">← العودة إلى التطبيق</button>
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-indigo-100 text-2xl">👤</div>
          <h2 className="mt-4 text-2xl font-black text-slate-900">حساب Lingivo</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">احفظ تقدمك وتابع التعلم من أجهزتك بعد إعداد خدمة الحسابات.</p>
        </div>
        {!configured ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-amber-900">
            <strong>Supabase غير مهيأ بعد.</strong>
            <p>أضف VITE_SUPABASE_URL وVITE_SUPABASE_ANON_KEY في متغيرات بيئة النشر، وأنشئ جداول قاعدة البيانات باستخدام ملف الترحيل المرفق. يظل استخدام المحتوى المحلي متاحًا دون تسجيل دخول.</p>
          </div>
        ) : loading ? (
          <p className="py-8 text-center text-sm text-slate-500">جارٍ التحقق من الجلسة…</p>
        ) : user ? (
          <div className="space-y-4">
            {passwordRecovery ? <form onSubmit={(event) => void submit(event)} className="space-y-4">
              <label className="block text-sm font-semibold text-slate-700">كلمة المرور الجديدة<input required type="password" minLength={6} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-left" dir="ltr" /></label>
              {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
              {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
              <button type="submit" disabled={busy} className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white disabled:opacity-50">{busy ? 'جارٍ التحديث…' : 'تحديث كلمة المرور'}</button>
            </form> : null}
            <div className="rounded-2xl bg-indigo-50 p-4">
              <p className="text-xs text-indigo-600">تم تسجيل الدخول</p>
              <p className="mt-1 break-all font-bold text-slate-900">{user.email}</p>
              <p className="mt-2 text-xs text-slate-500">{String(user.user_metadata.display_name ?? 'متعلم Lingivo')}</p>
            </div>
            {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
            {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
            <button type="button" disabled={busy} onClick={() => void handleSignOut()} className="w-full rounded-xl border border-slate-200 px-4 py-3 font-bold text-slate-700 disabled:opacity-50">
              {busy ? 'جارٍ التنفيذ…' : 'تسجيل الخروج'}
            </button>
          </div>
        ) : mode === 'choice' ? (
          <div className="space-y-4 text-center">
            <div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-violet-100 text-6xl">🦉</div>
            <h3 className="text-xl font-black text-slate-900">مرحبًا بك في Lingivo</h3>
            <p className="text-sm leading-6 text-slate-500">احفظ تقدمك وتابع رحلتك من أي جهاز.</p>
            <button type="button" onClick={() => setMode('signin')} className="w-full rounded-full bg-violet-600 px-4 py-4 font-extrabold text-white shadow-md">تسجيل الدخول</button>
            <button type="button" onClick={() => setMode('signup')} className="w-full rounded-full border-2 border-slate-200 bg-white px-4 py-4 font-extrabold text-slate-700">حساب جديد</button>
          </div>
        ) : (
          <>
            <div className="mb-5 flex flex-wrap gap-2">
              <button type="button" onClick={() => setMode('choice')} className="rounded-xl bg-slate-100 px-3 py-3 text-sm font-bold text-slate-600">رجوع</button>
              <button type="button" onClick={() => { setMode('signin'); setError(''); setMessage(''); }} className={`rounded-xl px-2 py-3 text-sm font-bold ${mode === 'signin' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}>دخول</button>
              <button type="button" onClick={() => { setMode('signup'); setError(''); setMessage(''); }} className={`rounded-xl px-2 py-3 text-sm font-bold ${mode === 'signup' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}>حساب جديد</button>
              <button type="button" onClick={() => { setMode('recovery'); setError(''); setMessage(''); }} className={`rounded-xl px-2 py-3 text-sm font-bold ${mode === 'recovery' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}>استعادة</button>
            </div>
            <form onSubmit={(event) => void submit(event)} className="space-y-4">
              {mode === 'signup' && <label className="block text-sm font-semibold text-slate-700">اسم العرض<input required maxLength={60} value={displayName} onChange={(event) => setDisplayName(event.target.value)} autoComplete="name" className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-indigo-400" placeholder="اسمك" /></label>}
              <label className="block text-sm font-semibold text-slate-700">البريد الإلكتروني<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-left outline-none focus:border-indigo-400" dir="ltr" placeholder="you@example.com" /></label>
              {mode !== 'recovery' && <label className="block text-sm font-semibold text-slate-700">كلمة المرور<input required type="password" minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-left outline-none focus:border-indigo-400" dir="ltr" placeholder="6 أحرف على الأقل" /></label>}
              {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm leading-6 text-rose-700">{error}</p>}
              {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm leading-6 text-emerald-800">{message}</p>}
              <button type="submit" disabled={busy} className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
                {busy ? 'جارٍ التنفيذ…' : mode === 'signin' ? 'تسجيل الدخول' : mode === 'signup' ? 'إنشاء الحساب' : 'إرسال رابط الاستعادة'}
              </button>
            </form>
          </>
        )}
      </div>
      <button type="button" onClick={onBack} className="w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-3 font-bold text-slate-700">المتابعة كضيف</button>
      <p className="text-center text-xs leading-6 text-slate-400">لا نطلب بيانات دفع لتسجيل الحساب. ولا تُخزّن كلمات المرور داخل تطبيق Lingivo.</p>
    </section>
  );
}
