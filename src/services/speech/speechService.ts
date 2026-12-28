import type { SpeechAdapter, SpeechCapabilities, SpeechRecognitionOptions, RecordingResult } from './types';
import { getAudioPlatform } from '../audio/nativeBridge';
import { NativeSpeechAdapter } from './adapters/nativeSpeechAdapter';
import { WebSpeechAdapter } from './adapters/webSpeechAdapter';
function createAdapter(): SpeechAdapter {
  const platform = getAudioPlatform();
  return platform === 'android' || platform === 'ios' ? new NativeSpeechAdapter() : new WebSpeechAdapter();
}
export class SpeechService {
  private adapter: SpeechAdapter;
  constructor(adapter: SpeechAdapter = createAdapter()) { this.adapter = adapter; }
  getCapabilities(): SpeechCapabilities { return this.adapter.getCapabilities(); }
  requestPermission(): Promise<boolean> { return this.adapter.requestPermission(); }
  startRecognition(options?: SpeechRecognitionOptions): Promise<string> { return this.adapter.startRecognition(options); }
  stopRecognition(): void { this.adapter.stopRecognition(); }
  startRecording(): Promise<void> { return this.adapter.startRecording(); }
  stopRecording(): Promise<RecordingResult> { return this.adapter.stopRecording(); }
}
export const speechService = new SpeechService();
