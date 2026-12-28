import type { AudioOptions, AudioPlatform } from './types';
import type { RecordingResult, SpeechRecognitionOptions } from '../speech/types';
export interface LingivoNativeAudioBridge {
  platform?: 'android' | 'ios';
  getCapabilities?: () => Promise<Partial<Record<'filePlayback' | 'textToSpeech' | 'pauseResume' | 'playbackRate', boolean>>>;
  playAsset?: (input: { uri: string; options?: AudioOptions }) => Promise<void>;
  speak?: (input: { text: string; options?: AudioOptions }) => Promise<void>;
  pause?: () => Promise<void>; resume?: () => Promise<void>; stop?: () => Promise<void>;
  setRate?: (input: { rate: number }) => Promise<void>; setVolume?: (input: { volume: number }) => Promise<void>;
  requestMicrophonePermission?: () => Promise<{ granted: boolean }>;
  startRecognition?: (options: SpeechRecognitionOptions) => Promise<{ transcript: string }>;
  stopRecognition?: () => Promise<void>; startRecording?: () => Promise<void>; stopRecording?: () => Promise<RecordingResult>;
}
declare global {
  interface Window {
    Capacitor?: { getPlatform?: () => string; isNativePlatform?: () => boolean };
    LingivoNativeAudio?: LingivoNativeAudioBridge;
  }
}
export function getNativeBridge(): LingivoNativeAudioBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  const platform = window.Capacitor?.getPlatform?.();
  return platform === 'android' || platform === 'ios' ? window.LingivoNativeAudio : undefined;
}
export function getAudioPlatform(): AudioPlatform {
  if (typeof window === 'undefined') return 'unknown';
  const platform = window.Capacitor?.getPlatform?.();
  return platform === 'android' || platform === 'ios' ? platform : 'web';
}
