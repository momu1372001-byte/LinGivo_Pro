import type { AudioAdapter, AudioCapabilities, AudioOptions } from './types';
import { mediaUri } from './types';
import { getAudioPlatform, getNativeBridge } from './nativeBridge';
import { NativeAudioAdapter } from './adapters/nativeAudioAdapter';
import { WebAudioAdapter } from './adapters/webAudioAdapter';
function createAdapter(): AudioAdapter {
  const platform = getAudioPlatform();
  return platform === 'android' || platform === 'ios' ? new NativeAudioAdapter() : new WebAudioAdapter();
}
export class AudioService {
  private adapter: AudioAdapter;
  constructor(adapter: AudioAdapter = createAdapter()) { this.adapter = adapter; }
  getCapabilities(): AudioCapabilities { return this.adapter.getCapabilities(); }
  async play(input: { audio?: string | { type?: string; value?: string }; text?: string; options?: AudioOptions }): Promise<void> {
    const uri = mediaUri(input.audio);
    if (uri) return this.adapter.playAsset(uri, input.options);
    if (input.text?.trim()) return this.adapter.speak(input.text.trim(), input.options);
    throw new Error('لا يوجد ملف صوتي أو نص صالح لتشغيله.');
  }
  pause(): void { this.adapter.pause(); } resume(): void { this.adapter.resume(); } stop(): void { this.adapter.stop(); }
  setRate(rate: number): void { this.adapter.setRate(rate); } setVolume(volume: number): void { this.adapter.setVolume(volume); }
}
export const audioService = new AudioService();
