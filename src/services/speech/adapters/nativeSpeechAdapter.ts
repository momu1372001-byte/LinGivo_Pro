import type { SpeechAdapter, SpeechCapabilities, SpeechRecognitionOptions, RecordingResult } from '../types';
import { getNativeBridge } from '../../audio/nativeBridge';
export class NativeSpeechAdapter implements SpeechAdapter {
  private get bridge() { return getNativeBridge(); }
  getCapabilities(): SpeechCapabilities {
    const b = this.bridge; return { microphone: b?.requestMicrophonePermission ? 'available' : 'unavailable',
      recognition: b?.startRecognition ? 'available' : 'unavailable', recording: b?.startRecording && b.stopRecording ? 'available' : 'unavailable',
      reason: 'تتطلب قدرات الصوت الأصلية إضافة Android/iOS وربط أذونات النظام.' };
  }
  async requestPermission(): Promise<boolean> { if (!this.bridge?.requestMicrophonePermission) return false; return (await this.bridge.requestMicrophonePermission()).granted; }
  async startRecognition(options?: SpeechRecognitionOptions): Promise<string> {
    if (!this.bridge?.startRecognition) throw new Error('التعرف على الكلام الأصلي غير موصول على هذا الجهاز.');
    return (await this.bridge.startRecognition(options ?? {})).transcript;
  }
  stopRecognition(): void { void this.bridge?.stopRecognition?.(); }
  async startRecording(): Promise<void> { if (!this.bridge?.startRecording) throw new Error('التسجيل الأصلي غير موصول على هذا الجهاز.'); await this.bridge.startRecording(); }
  async stopRecording(): Promise<RecordingResult> { if (!this.bridge?.stopRecording) throw new Error('التسجيل الأصلي غير موصول على هذا الجهاز.'); return this.bridge.stopRecording(); }
}
