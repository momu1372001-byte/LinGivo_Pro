import { useState } from 'react';
import { speechService } from '@/services/speech/speechService';
export function SpeechPracticePanel() {
  const [listening, setListening] = useState(false); const [transcript, setTranscript] = useState(''); const [error, setError] = useState('');
  const capabilities = speechService.getCapabilities();
  async function start() {
    setError(''); setTranscript('');
    try {
      const granted = await speechService.requestPermission();
      if (!granted) throw new Error('إذن الميكروفون غير متاح. تحقق من إعدادات المتصفح أو الجهاز.');
      setListening(true);
      const result = await speechService.startRecognition({ language: 'en-US', continuous: false, interimResults: false });
      setTranscript(result);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'تعذّر تشغيل الميكروفون.'); }
    finally { setListening(false); }
  }
  function stop() { speechService.stopRecognition(); setListening(false); }
  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5" dir="rtl">
    <div><h3 className="font-bold text-slate-900">اختبار الميكروفون والتعرف على الكلام</h3>
      <p className="mt-1 text-sm leading-6 text-slate-500">قل جملة باللغة الإنجليزية، وسيعرض التطبيق النص الذي تعرّف عليه النظام. هذا اختبار للتعرف على الكلام وليس تقييمًا آليًا لدقة النطق.</p></div>
    <div className="grid gap-2 text-xs sm:grid-cols-3">
      <Capability label="الميكروفون" available={capabilities.microphone === 'available'} />
      <Capability label="التعرف على الكلام" available={capabilities.recognition === 'available'} />
      <Capability label="تسجيل الصوت" available={capabilities.recording === 'available'} />
    </div>
    {listening ? <button type="button" onClick={stop} className="w-full rounded-xl bg-rose-600 px-4 py-3 font-bold text-white">إيقاف الاستماع</button>
      : <button type="button" onClick={() => void start()} className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white">🎙️ ابدأ التحدث بالإنجليزية</button>}
    {transcript && <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800" dir="ltr">{transcript}</p>}
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}
    <p className="text-xs leading-5 text-slate-400">قد يتطلب التعرف على الكلام اتصالًا بالإنترنت ودعمًا من المتصفح. على Android وiOS لن تتوفر الميزات الأصلية حتى تثبيت وربط إضافة الصوت الخاصة بالحاوية الأصلية.</p>
  </section>;
}
function Capability({ label, available }: { label: string; available: boolean }) {
  return <div className="rounded-lg bg-slate-50 p-3"><span className={available ? 'text-emerald-700' : 'text-rose-700'}>{available ? '● متاح مبدئيًا' : '● غير متاح'}</span><p className="mt-1 text-slate-500">{label}</p></div>;
}
