import type { AudioAdapter, AudioCapabilities, AudioOptions } from '../types';
import { clampRate, clampVolume } from '../types';
import { getAudioPlatform, getNativeBridge } from '../nativeBridge';
export class NativeAudioAdapter implements AudioAdapter {
  readonly platform = getAudioPlatform() === 'ios' ? 'ios' : 'android';
  private get bridge() { return getNativeBridge(); }
  getCapabilities(): AudioCapabilities {
    const b = this.bridge;
    return { platform: this.platform, filePlayback: b?.playAsset ? 'available' : 'unavailable',
      textToSpeech: b?.speak ? 'available' : 'unavailable', pauseResume: b?.pause && b.resume ? 'available' : 'unavailable',
      playbackRate: b?.setRate ? 'available' : 'unavailable',
      reason: b ? 'تعتمد القدرات على الإضافة الأصلية المثبتة في التطبيق.' : 'لم يتم توصيل إضافة الصوت الأصلية في حاوية Android/iOS بعد.' };
  }
  async playAsset(uri: string, options?: AudioOptions): Promise<void> { if (!this.bridge?.playAsset) throw new Error('مشغل الصوت الأصلي غير موصول على هذا الجهاز.'); await this.bridge.playAsset({ uri, options }); }
  async speak(text: string, options?: AudioOptions): Promise<void> { if (!this.bridge?.speak) throw new Error('النطق الأصلي غير موصول على هذا الجهاز.'); await this.bridge.speak({ text, options }); }
  pause(): void { void this.bridge?.pause?.(); } resume(): void { void this.bridge?.resume?.(); } stop(): void { void this.bridge?.stop?.(); }
  setRate(rate: number): void { void this.bridge?.setRate?.({ rate: clampRate(rate) }); }
  setVolume(volume: number): void { void this.bridge?.setVolume?.({ volume: clampVolume(volume) }); }
}
