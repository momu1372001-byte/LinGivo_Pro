import type { AudioAdapter, AudioCapabilities, AudioOptions } from '../types';
import { clampRate, clampVolume } from '../types';
type SpeechWindow = Window & typeof globalThis;
export class WebAudioAdapter implements AudioAdapter {
  readonly platform = 'web' as const;
  private currentAudio?: HTMLAudioElement;
  private rate = 1;
  private volume = 1;
  getCapabilities(): AudioCapabilities {
    const speech = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
    return { platform: this.platform, filePlayback: typeof Audio !== 'undefined' ? 'available' : 'unavailable',
      textToSpeech: speech ? 'limited' : 'unavailable', pauseResume: speech || typeof Audio !== 'undefined' ? 'available' : 'unavailable',
      playbackRate: speech || typeof Audio !== 'undefined' ? 'available' : 'unavailable',
      reason: speech ? 'يعتمد النطق على الأصوات المثبتة في المتصفح ونظام التشغيل.' : 'ميزة تحويل النص إلى كلام غير مدعومة في هذا المتصفح.' };
  }
  async playAsset(uri: string, options: AudioOptions = {}): Promise<void> {
    this.stop();
    const audio = new Audio(uri); this.currentAudio = audio; audio.preload = 'metadata';
    audio.volume = clampVolume(options.volume ?? this.volume); audio.playbackRate = clampRate(options.rate ?? this.rate); audio.loop = options.loop ?? false;
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => { audio.removeEventListener('ended', onEnded); audio.removeEventListener('error', onError); };
      const onEnded = () => { cleanup(); resolve(); };
      const onError = () => { cleanup(); reject(new Error('تعذّر تشغيل الملف الصوتي. تحقق من الرابط وصيغة الملف.')); };
      audio.addEventListener('ended', onEnded, { once: true }); audio.addEventListener('error', onError, { once: true });
      void audio.play().catch((error: unknown) => { cleanup(); reject(error instanceof Error ? error : new Error('تعذّر بدء تشغيل الصوت. قد يتطلب المتصفح تفاعلًا مباشرًا من المستخدم.')); });
    });
  }
  async speak(text: string, options: AudioOptions = {}): Promise<void> {
    const w = typeof window === 'undefined' ? undefined : window as SpeechWindow;
    if (!w?.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') throw new Error('تحويل النص إلى كلام غير متاح في هذا المتصفح.');
    this.stop();
    const utterance = new SpeechSynthesisUtterance(text);
    const language = options.language ?? 'en'; const dialect = options.dialect === 'UK' ? 'GB' : options.dialect === 'US' ? 'US' : undefined;
    const locale = dialect ? language + '-' + dialect : language;
    utterance.lang = locale; utterance.rate = clampRate(options.rate ?? this.rate);
    utterance.pitch = Math.min(2, Math.max(0.5, options.pitch ?? 1)); utterance.volume = clampVolume(options.volume ?? this.volume);
    const voices = w.speechSynthesis.getVoices();
    const voice = voices.find((item) => item.lang.toLowerCase() === locale.toLowerCase()) ?? voices.find((item) => item.lang.toLowerCase().startsWith(language.toLowerCase()));
    if (voice) utterance.voice = voice;
    await new Promise<void>((resolve, reject) => {
      utterance.onend = () => resolve();
      utterance.onerror = (event) => reject(new Error('تعذّر نطق النص: ' + (event.error || 'speech error')));
      w.speechSynthesis.speak(utterance);
    });
  }
  pause(): void { this.currentAudio?.pause(); if (typeof speechSynthesis !== 'undefined') speechSynthesis.pause(); }
  resume(): void { if (this.currentAudio) void this.currentAudio.play().catch(() => undefined); if (typeof speechSynthesis !== 'undefined') speechSynthesis.resume(); }
  stop(): void { if (this.currentAudio) { this.currentAudio.pause(); this.currentAudio.currentTime = 0; this.currentAudio = undefined; } if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); }
  setRate(rate: number): void { this.rate = clampRate(rate); if (this.currentAudio) this.currentAudio.playbackRate = this.rate; }
  setVolume(volume: number): void { this.volume = clampVolume(volume); if (this.currentAudio) this.currentAudio.volume = this.volume; }
}
