import { Capacitor } from '@capacitor/core';
import type { AudioPlatform } from './types';

export function getAudioPlatform(): AudioPlatform {
  if (!Capacitor.isNativePlatform()) return 'web';
  const platform = Capacitor.getPlatform();
  return platform === 'android' || platform === 'ios' ? platform : 'unknown';
}
