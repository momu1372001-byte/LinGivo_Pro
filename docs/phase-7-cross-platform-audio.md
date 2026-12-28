# Phase 7 — Cross-platform audio and speech foundation

## What this phase adds

- Platform-neutral audio contracts for file playback, text-to-speech, pause/resume, playback rate, and volume.
- A web adapter using HTML audio and browser speech synthesis, with explicit capability reporting and actionable errors.
- Platform-neutral speech contracts for microphone permission, speech recognition, and recording.
- A web adapter using browser speech recognition where supported, plus getUserMedia and MediaRecorder for recording.
- Native Android/iOS adapter contracts behind the LingivoNativeAudio bridge. The service detects a Capacitor Android/iOS runtime and uses the bridge only when it exists.
- Reusable audio controls connected to vocabulary, story pages, and dialogue lines.
- A speaking practice panel that tests microphone permission and speech recognition without claiming to score pronunciation.

## Important platform boundary

The current repository is a Vite web application. It does not yet contain a Capacitor shell, Android/iOS projects, or installed native audio/speech plugins. This phase therefore provides the native integration contract and truthful unavailable states; it does not claim native Android/iOS playback, TTS, recording, or recognition is operational.

To activate native audio in a mobile build, the mobile wrapper must implement the LingivoNativeAudio bridge contract and map it to native playback/TTS/microphone/recognition APIs. Required operations and capability reporting are defined in src/services/audio/nativeBridge.ts. Microphone permissions and platform privacy descriptions must be configured in the native projects.

## Source fidelity

The v51 HTML uses speechSynthesis for word/sentence/dialogue playback and browser SpeechRecognition/webkitSpeechRecognition for microphone input. These browser APIs are not treated as universal mobile implementations. The new services keep source behaviors available on compatible web browsers while separating native platform behavior.

## Validation limits

- CI should run content verification, lesson-engine checks, TypeScript, ESLint, and production build.
- Browser interaction should be manually tested on supported browsers with audio output and a microphone.
- Android and iOS require actual native builds, plugin implementation, and physical-device tests. No device validation is claimed by this phase until those tests occur.
