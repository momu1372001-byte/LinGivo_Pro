import type { RecordingResult, SpeechAdapter, SpeechCapabilities, SpeechRecognitionOptions } from '../types';
interface RecognitionAlternative { transcript: string }
interface RecognitionResult { 0: RecognitionAlternative; isFinal: boolean }
interface RecognitionEvent { results: ArrayLike<RecognitionResult> }
interface RecognitionErrorEvent { error: string }
interface RecognitionInstance {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  onresult: ((event: RecognitionEvent) => void) | null; onerror: ((event: RecognitionErrorEvent) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
interface RecognitionConstructor { new(): RecognitionInstance }
type RecognitionWindow = Window & { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
export class WebSpeechAdapter implements SpeechAdapter {
  private recognition?: RecognitionInstance; private stream?: MediaStream; private recorder?: MediaRecorder;
  private chunks: BlobPart[] = []; private recordingStartedAt = 0;
  private resolveRecognition?: (value: string) => void; private rejectRecognition?: (reason: Error) => void;
  getCapabilities(): SpeechCapabilities {
    const w = typeof window === 'undefined' ? undefined : window as RecognitionWindow;
    return { microphone: typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia ? 'available' : 'unavailable',
      recognition: w && (w.SpeechRecognition || w.webkitSpeechRecognition) ? 'available' : 'unavailable',
      recording: typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia ? 'available' : 'unavailable',
      reason: 'التعرف على الكلام في الويب يعتمد على دعم المتصفح وخدمات النظام؛ وقد يتطلب اتصالًا بالإنترنت.' };
  }
  async requestPermission(): Promise<boolean> {
    if (!navigator.mediaDevices?.getUserMedia) return false;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); stream.getTracks().forEach((track) => track.stop()); return true;
  }
  async startRecognition(options: SpeechRecognitionOptions = {}): Promise<string> {
    this.stopRecognition();
    const w = window as RecognitionWindow; const Recognition = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Recognition) throw new Error('التعرف على الكلام غير مدعوم في هذا المتصفح. يمكنك استخدام إدخال النص بدلًا منه.');
    return new Promise<string>((resolve, reject) => {
      const recognition = new Recognition(); this.recognition = recognition; this.resolveRecognition = resolve; this.rejectRecognition = reject;
      recognition.lang = options.language ?? 'en-US'; recognition.continuous = options.continuous ?? false;
      recognition.interimResults = options.interimResults ?? false; recognition.maxAlternatives = options.maxAlternatives ?? 1;
      recognition.onresult = (event) => {
        const result = event.results[event.results.length - 1];
        if (result?.[0]?.transcript) { this.resolveRecognition?.(result[0].transcript.trim()); this.resolveRecognition = undefined; this.rejectRecognition = undefined; }
      };
      recognition.onerror = (event) => { this.rejectRecognition?.(new Error(this.describeError(event.error))); this.resolveRecognition = undefined; this.rejectRecognition = undefined; };
      recognition.onend = () => {
        this.recognition = undefined;
        if (this.resolveRecognition) { this.rejectRecognition?.(new Error('انتهى الاستماع دون التقاط كلام واضح.')); this.resolveRecognition = undefined; this.rejectRecognition = undefined; }
      };
      try { recognition.start(); } catch (error) { this.recognition = undefined; reject(error instanceof Error ? error : new Error('تعذّر بدء التعرف على الكلام.')); }
    });
  }
  stopRecognition(): void {
    const active = this.recognition;
    this.recognition = undefined;
    this.resolveRecognition = undefined;
    this.rejectRecognition = undefined;
    if (active) {
      active.onresult = null;
      active.onerror = null;
      active.onend = null;
      active.abort();
    }
  }
  async startRecording(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('تسجيل الصوت غير مدعوم في هذا المتصفح.');
    if (this.recorder?.state === 'recording') await this.stopRecording(); else this.cleanupRecording();
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); this.chunks = [];
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((type) => MediaRecorder.isTypeSupported(type));
    this.recorder = mime ? new MediaRecorder(this.stream, { mimeType: mime }) : new MediaRecorder(this.stream);
    this.recordingStartedAt = Date.now(); this.recorder.ondataavailable = (event) => { if (event.data.size) this.chunks.push(event.data); }; this.recorder.start();
  }
  async stopRecording(): Promise<RecordingResult> {
    const recorder = this.recorder; if (!recorder) throw new Error('لا يوجد تسجيل صوتي نشط.');
    return new Promise<RecordingResult>((resolve, reject) => {
      recorder.onstop = () => { const mimeType = recorder.mimeType || 'application/octet-stream'; const blob = new Blob(this.chunks, { type: mimeType });
        const durationMs = Math.max(0, Date.now() - this.recordingStartedAt); this.cleanupRecording(); resolve({ blob, mimeType, durationMs }); };
      recorder.onerror = () => { this.cleanupRecording(); reject(new Error('حدث خطأ أثناء تسجيل الصوت.')); }; recorder.stop();
    });
  }
  private cleanupRecording(): void { this.stream?.getTracks().forEach((track) => track.stop()); this.stream = undefined; this.recorder = undefined; this.chunks = []; }
  private describeError(error: string): string {
    const messages: Record<string, string> = { 'not-allowed': 'تم رفض إذن الميكروفون.', 'service-not-allowed': 'خدمة التعرف على الكلام غير مسموح بها.',
      'no-speech': 'لم يتم اكتشاف كلام. حاول مرة أخرى.', 'audio-capture': 'لم يتم العثور على ميكروفون صالح.',
      network: 'تعذّر الاتصال بخدمة التعرف على الكلام.', aborted: 'تم إيقاف الاستماع.' };
    return messages[error] ?? 'تعذّر التعرف على الكلام. تحقق من الميكروفون وحاول مجددًا.';
  }
}
