import { useState, type FormEvent } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { askLingivoTutor, type TutorMessage } from '@/services/ai/aiTutor';

export function AiTutorPage({ onBack }: { onBack: () => void }) {
  const { user, configured } = useAuth();
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || busy) return;
    const next = [...messages, { role: 'user' as const, content: question }];
    setMessages(next);
    setDraft('');
    setError('');
    setBusy(true);
    try {
      const answer = await askLingivoTutor(question, messages);
      setMessages([...next, { role: 'assistant', content: answer }]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'حدث خطأ غير متوقع.');
      setDraft(question);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-3xl space-y-5" dir="rtl">
      <button type="button" onClick={onBack} className="text-sm font-semibold text-indigo-700">← الرئيسية</button>
      <header className="rounded-3xl bg-gradient-to-br from-indigo-700 to-violet-700 p-6 text-white">
        <p className="text-sm text-indigo-100">Lingivo AI</p>
        <h2 className="mt-2 text-2xl font-black">المدرّس الذكي</h2>
        <p className="mt-2 text-sm leading-6 text-indigo-100">اسأل عن الإنجليزية، القواعد، المفردات أو اطلب أمثلة وتمارين. سيشرح لك بالعربية عند الحاجة.</p>
      </header>
      {!configured ? <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">يلزم إعداد Supabase قبل تفعيل المدرّس الذكي.</div>
        : !user ? <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700">سجّل الدخول من صفحة الحساب لاستخدام هذه الميزة.</div>
        : <>
          <div className="min-h-64 space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
            {messages.length === 0 ? <p className="py-12 text-center text-sm text-slate-500">مثال: اشرح لي الفرق بين Present Simple وPresent Continuous.</p> :
              messages.map((item, index) => <article key={index} className={item.role === 'user' ? 'mr-8 rounded-2xl bg-indigo-50 p-4' : 'ml-8 rounded-2xl bg-slate-50 p-4'}>
                <p className="mb-2 text-xs font-bold text-indigo-700">{item.role === 'user' ? 'أنت' : 'Lingivo AI'}</p>
                <p className="whitespace-pre-wrap text-sm leading-7 text-slate-800">{item.content}</p>
              </article>)}
            {busy && <p className="text-sm text-slate-500">يفكر المدرّس الذكي…</p>}
          </div>
          {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          <form onSubmit={submit} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row">
            <textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={2000} rows={3} disabled={busy} placeholder="اكتب سؤالك هنا…" className="min-h-20 flex-1 resize-y rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-indigo-400" />
            <button type="submit" disabled={busy || !draft.trim()} className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'جارٍ الإرسال…' : 'إرسال السؤال'}</button>
          </form>
          <p className="text-xs leading-5 text-slate-400">تجنّب إدخال كلمات المرور أو المعلومات الشخصية الحساسة. قد تكون إجابات الذكاء الاصطناعي غير دقيقة وتحتاج إلى مراجعة.</p>
        </>}
    </section>
  );
}
