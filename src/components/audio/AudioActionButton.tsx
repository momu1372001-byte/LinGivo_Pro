import { useState } from 'react';
import { audioService } from '@/services/audio/audioService';
import type { AudioOptions } from '@/services/audio/types';
interface Props { text?: string; audio?: string | { type?: string; value?: string }; options?: AudioOptions; label?: string; className?: string; }
export function AudioActionButton({ text, audio, options, label = 'استمع', className = '' }: Props) {
  const [busy, setBusy] = useState(false); const [paused, setPaused] = useState(false); const [error, setError] = useState('');
  async function play() { setBusy(true); setPaused(false); setError(''); try { await audioService.play({ text, audio, options }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'تعذّر تشغيل الصوت.'); } finally { setBusy(false); setPaused(false); } }
  function togglePause() { if (paused) { audioService.resume(); setPaused(false); } else { audioService.pause(); setPaused(true); } }
  function stop() { audioService.stop(); setBusy(false); setPaused(false); }
  return <span className="inline-flex flex-col items-start gap-1">
    <span className="inline-flex flex-wrap gap-1">
      <button type="button" onClick={() => void play()} disabled={busy || (!text && !audio)}
        className={`rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 ${className}`}>
        {busy ? 'جارٍ التشغيل…' : '🔊 ' + label}
      </button>
      {busy && <><button type="button" onClick={togglePause} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">{paused ? 'استئناف' : 'إيقاف مؤقت'}</button>
        <button type="button" onClick={stop} className="rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">إيقاف</button></>}
    </span>
    {error && <span role="status" className="max-w-56 text-xs text-rose-600">{error}</span>}
  </span>;
}
