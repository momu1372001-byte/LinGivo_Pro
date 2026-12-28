export type AudioPlatform = 'web' | 'android' | 'ios' | 'unknown';
export type AudioCapabilityState = 'available' | 'limited' | 'unavailable';
export interface AudioCapabilities { platform: AudioPlatform; filePlayback: AudioCapabilityState; textToSpeech: AudioCapabilityState; pauseResume: AudioCapabilityState; playbackRate: AudioCapabilityState; reason?: string; }
export interface AudioOptions { language?: string; dialect?: 'US' | 'UK' | string; rate?: number; pitch?: number; volume?: number; loop?: boolean; }
export interface AudioAdapter { readonly platform: AudioPlatform; getCapabilities(): AudioCapabilities; playAsset(uri: string, options?: AudioOptions): Promise<void>; speak(text: string, options?: AudioOptions): Promise<void>; pause(): void; resume(): void; stop(): void; setRate(rate: number): void; setVolume(volume: number): void; }
export function clampRate(rate = 1): number { return Math.min(1.5, Math.max(0.5, rate)); }
export function clampVolume(volume = 1): number { return Math.min(1, Math.max(0, volume)); }
export function mediaUri(reference: string | { type?: string; value?: string } | undefined): string | undefined {
  if (typeof reference === 'string') return reference.trim() || undefined;
  if (reference && reference.type !== 'emoji' && typeof reference.value === 'string') return reference.value.trim() || undefined;
  return undefined;
}
