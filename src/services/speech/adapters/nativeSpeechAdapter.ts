import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import type { SpeechAdapter, SpeechCapabilities, SpeechRecognitionOptions, RecordingResult } from '../types';

export class NativeSpeechAdapter implements SpeechAdapter {
  getCapabilities(): SpeechCapabilities {
    return {
      microphone: 'available',
      recognition: 'available',
      // Speech recognition grants microphone access, but the selected plugin does not expose raw audio recording.
      recording: 'unavailable',
      reason: 'التعرف على الكلام يعمل عبر إضافة Capacitor الأصلية. تسجيل ملف صوت خام غير موصول في هذه النسخة.',
    };
  }

  async requestPermission(): Promise<boolean> {
    const permission = await SpeechRecognition.requestPermissions();
    return permission.speechRecognition === 'granted';
  }

  async startRecognition(options: SpeechRecognitionOptions = {}): Promise<string> {
    const available = await SpeechRecognition.available();
    if (!available.available) throw new Error('خدمة التعرف على الكلام غير متاحة على هذا الجهاز.');
    const result = await SpeechRecognition.start({
      language: options.language ?? 'en-US',
      maxResults: options.maxAlternatives ?? 1,
      partialResults: false,
      popup: false,
    });
    const transcript = result.matches?.[0]?.trim();
    if (!transcript) throw new Error('انتهى الاستماع دون التقاط كلام واضح.');
    return transcript;
  }

  stopRecognition(): void {
    void SpeechRecognition.stop().catch(() => undefined);
  }

  async startRecording(): Promise<void> {
    throw new Error('تسجيل الصوت الخام غير متاح في النسخة الأصلية الحالية؛ المتاح هو التعرف على الكلام.');
  }

  async stopRecording(): Promise<RecordingResult> {
    throw new Error('لا يوجد تسجيل صوت خام أصلي متاح للإيقاف.');
  }
}
