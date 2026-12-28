import { NativeAudio } from '@capacitor-community/native-audio';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import type { AudioAdapter, AudioCapabilities, AudioOptions } from '../types';
import { clampRate, clampVolume } from '../types';
import { getAudioPlatform } from '../nativeBridge';

let sequence = 0;

export class NativeAudioAdapter implements AudioAdapter {
  readonly platform = getAudioPlatform() === 'ios' ? 'ios' : 'android';
  private activeAssetId?: string;
  private rate = 1;
  private volume = 1;

  getCapabilities(): AudioCapabilities {
    return {
      platform: this.platform,
      filePlayback: 'available',
      textToSpeech: 'available',
      pauseResume: 'available',
      // The native audio plugin does not expose playback-rate control for audio files.
      // The native TTS plugin does support rate control for synthesized speech.
      playbackRate: 'limited',
      reason: 'التشغيل والقراءة الصوتية والتعرف على الكلام تستخدم إضافات Capacitor الأصلية. تغيير السرعة متاح للنطق الاصطناعي فقط.',
    };
  }

  async playAsset(uri: string, options?: AudioOptions): Promise<void> {
    const assetId = `lingivo-audio-${++sequence}`;
    const absoluteUri = this.resolveUri(uri);
    if (this.activeAssetId) {
      await NativeAudio.stop({ assetId: this.activeAssetId }).catch(() => undefined);
      await NativeAudio.unload({ assetId: this.activeAssetId }).catch(() => undefined);
    }
    await NativeAudio.preload({
      assetId,
      assetPath: absoluteUri,
      audioChannelNum: 1,
      volume: clampVolume(options?.volume ?? this.volume),
      isUrl: true,
    });
    this.activeAssetId = assetId;
    await NativeAudio.play({ assetId });
  }

  async speak(text: string, options?: AudioOptions): Promise<void> {
    await TextToSpeech.stop().catch(() => undefined);
    await TextToSpeech.speak({
      text,
      lang: this.languageTag(options),
      rate: clampRate(options?.rate ?? this.rate),
      pitch: options?.pitch ?? 1,
      volume: clampVolume(options?.volume ?? this.volume),
      category: 'playback',
      queueStrategy: 1,
    });
  }

  pause(): void {
    if (this.activeAssetId) void NativeAudio.pause({ assetId: this.activeAssetId }).catch(() => undefined);
    void TextToSpeech.stop().catch(() => undefined);
  }

  resume(): void {
    if (this.activeAssetId) void NativeAudio.resume({ assetId: this.activeAssetId }).catch(() => undefined);
  }

  stop(): void {
    if (this.activeAssetId) {
      const id = this.activeAssetId;
      this.activeAssetId = undefined;
      void NativeAudio.stop({ assetId: id }).catch(() => undefined);
      void NativeAudio.unload({ assetId: id }).catch(() => undefined);
    }
    void TextToSpeech.stop().catch(() => undefined);
  }

  setRate(rate: number): void {
    this.rate = clampRate(rate);
  }

  setVolume(volume: number): void {
    this.volume = clampVolume(volume);
    if (this.activeAssetId) {
      void NativeAudio.setVolume({ assetId: this.activeAssetId, volume: this.volume }).catch(() => undefined);
    }
  }

  private languageTag(options?: AudioOptions): string {
    const language = options?.language ?? 'en';
    if (language.includes('-')) return language;
    const dialect = options?.dialect === 'UK' ? 'GB' : 'US';
    return `${language}-${dialect}`;
  }

  private resolveUri(uri: string): string {
    if (/^(https?:|file:)/i.test(uri)) return uri;
    return new URL(uri, window.location.href).toString();
  }
}
