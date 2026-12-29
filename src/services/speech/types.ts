export interface SpeechRecognitionOptions { language?: string; continuous?: boolean; interimResults?: boolean; maxAlternatives?: number; }
export interface RecordingResult { blob: Blob; mimeType: string; durationMs: number; }
export interface SpeechCapabilities { microphone: 'available' | 'unavailable'; recognition: 'available' | 'unavailable'; recording: 'available' | 'unavailable'; reason?: string; }
export interface SpeechAdapter {
  getCapabilities(): SpeechCapabilities; requestPermission(): Promise<boolean>;
  startRecognition(options?: SpeechRecognitionOptions): Promise<string>; stopRecognition(): void;
  startRecording(): Promise<void>; stopRecording(): Promise<RecordingResult>;
}
