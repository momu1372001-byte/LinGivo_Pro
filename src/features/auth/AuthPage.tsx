import { useState, type FormEvent } from 'react';
import { V51Owl } from '../../app/V51Chrome';
import { useAuth } from './AuthProvider';
import './auth-page.css';

type AuthMode = 'signin' | 'signup' | 'recovery';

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
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  function changeMode(next: AuthMode) {
    setMode(next);
    setError('');
    setMessage('');
  }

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
        await signIn(email.trim(), password);
        setMessage('تم تسجيل الدخول بنجاح.');
      } else if (mode === 'signup') {
        if (password.length < 6) throw new Error('يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.');
        const result = await signUp(email.trim(), password, displayName.trim());
        setMessage(result.confirmationRequired
          ? 'تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيده قبل تسجيل الدخول.'
          : 'تم إنشاء الحساب وتسجيل الدخول بنجاح.');
      } else {
        await sendPasswordReset(email.trim());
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
    <section className="v51-auth" dir="rtl">
      <div className="v51-auth__orbs" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <div className="v51-auth__inner">
        <button type="button" onClick={onBack} className="v51-auth__back">← العودة إلى التطبيق</button>

        <header className="v51-auth__brand">
          <div className="v51-auth__owl"><V51Owl /></div>
          <h1 dir="ltr">Lingivo</h1>
          <p>احفظ تقدمك وتابع التعلم من أجهزتك.</p>
        </header>

        {!configured ? (
          <div className="v51-auth__notice" role="status">
            <strong>Supabase غير مهيأ بعد.</strong>
            <p>أضف VITE_SUPABASE_URL وVITE_SUPABASE_ANON_KEY في متغيرات بيئة النشر، وأنشئ جداول قاعدة البيانات باستخدام ملف الترحيل المرفق. يظل استخدام المحتوى المحلي متاحًا دون تسجيل دخول.</p>
          </div>
        ) : loading ? (
          <p className="v51-auth__status" role="status">جارٍ التحقق من الجلسة…</p>
        ) : user ? (
          <div className="v51-auth__panel">
            {passwordRecovery ? (
              <form onSubmit={(event) => void submit(event)} className="v51-auth__form">
                <label className="v51-auth__field">
                  <span>كلمة المرور الجديدة</span>
                  <input required type="password" minLength={6} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" dir="ltr" />
                </label>
                {error && <p role="alert" className="v51-auth__error">{error}</p>}
                {message && <p role="status" className="v51-auth__message">{message}</p>}
                <button type="submit" disabled={busy} className="v51-auth__primary">{busy ? 'جارٍ التحديث…' : 'تحديث كلمة المرور'}</button>
              </form>
            ) : (
              <div className="v51-auth__signed">
                <span>تم تسجيل الدخول</span>
                <strong dir="ltr">{user.email}</strong>
                <small>{String(user.user_metadata.display_name ?? 'متعلم Lingivo')}</small>
                {error && <p role="alert" className="v51-auth__error">{error}</p>}
                {message && <p role="status" className="v51-auth__message">{message}</p>}
                <button type="button" disabled={busy} onClick={() => void handleSignOut()} className="v51-auth__secondary">
                  {busy ? 'جارٍ التنفيذ…' : 'تسجيل الخروج'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="v51-auth__panel">
            <div className="v51-auth__tabs" role="tablist" aria-label="نوع الحساب">
              <button type="button" role="tab" aria-selected={mode === 'signin'} className={mode === 'signin' ? 'active' : ''} onClick={() => changeMode('signin')}>تسجيل الدخول</button>
              <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'active' : ''} onClick={() => changeMode('signup')}>حساب جديد</button>
            </div>

            <form onSubmit={(event) => void submit(event)} className="v51-auth__form">
              {mode === 'signup' && (
                <label className="v51-auth__field">
                  <span>الاسم</span>
                  <input required maxLength={14} value={displayName} onChange={(event) => setDisplayName(event.target.value)} autoComplete="name" placeholder="ما اسمك؟" />
                </label>
              )}
              <label className="v51-auth__field">
                <span>البريد الإلكتروني</span>
                <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" dir="ltr" placeholder="name@example.com" />
              </label>
              {mode !== 'recovery' && (
                <label className="v51-auth__field">
                  <span>كلمة المرور</span>
                  <div className="v51-auth__password">
                    <input required type={showPassword ? 'text' : 'password'} minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} dir="ltr" placeholder="••••••••" />
                    <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}>{showPassword ? '🙈' : '👁️'}</button>
                  </div>
                </label>
              )}
              {mode === 'signin' && <button type="button" className="v51-auth__link" onClick={() => changeMode('recovery')}>نسيت كلمة المرور؟</button>}
              {mode === 'recovery' && <p className="v51-auth__hint">أدخل بريدك الإلكتروني لنرسل إليك رابط إعادة تعيين كلمة المرور.</p>}
              {error && <p role="alert" className="v51-auth__error">{error}</p>}
              {message && <p role="status" className="v51-auth__message">{message}</p>}
              <button type="submit" disabled={busy} className="v51-auth__primary">
                {busy ? 'جارٍ التنفيذ…' : mode === 'signin' ? 'دخول' : mode === 'signup' ? 'إنشاء الحساب' : 'إرسال رابط الاستعادة'}
              </button>
            </form>
          </div>
        )}

        {!user && (
          <>
            <div className="v51-auth__divider"><span>أو</span></div>
            <button type="button" onClick={onBack} className="v51-auth__guest">👤 المتابعة كضيف</button>
            <p className="v51-auth__note">تعلّم بدون حساب، وسيبقى تقدمك محفوظًا على هذا الجهاز.</p>
          </>
        )}
      </div>
    </section>
  );
}
