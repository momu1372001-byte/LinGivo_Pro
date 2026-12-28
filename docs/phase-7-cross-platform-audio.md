# Phase 7 — Cross-platform audio and speech

## Implemented web and native service layer

- Platform-neutral audio and speech contracts remain the public application API.
- Web playback and browser speech synthesis continue to use the existing web adapter.
- Capacitor 8.7.2 is configured for the existing Vite/React app with `com.lingivo.app` and `dist` as the web output.
- Native audio-file playback uses `@capacitor-community/native-audio` (Android, iOS and web plugin implementation).
- Native text-to-speech uses `@capacitor-community/text-to-speech`, including language, rate, pitch and volume options.
- Native speech recognition and microphone permission requests use `@capacitor-community/speech-recognition`.
- The application detects the platform using Capacitor itself; it no longer relies on an unimplemented global `window.LingivoNativeAudio` bridge.
- Vocabulary, story and dialogue controls continue to call the same `audioService` and `speechService` interfaces.

## Dependency compatibility

The project pins Capacitor packages to 8.7.2 and the compatible community plugin major versions to 8.0.0. The CI workflow refreshes `package-lock.json` from the declared dependencies before running `npm ci`, then commits a changed lockfile on the phase branch.

## Create and synchronize the native projects

Run these commands from the repository root on a machine with the relevant native toolchains:

```bash
npm ci
npm run build
npm run cap:add:android
npm run cap:sync
```

For iOS, use macOS with Xcode and CocoaPods:

```bash
npm run cap:add:ios
npm run cap:configure:ios
npm run cap:sync
npm run cap:open:ios
```

For Android, open the generated project in Android Studio with an installed Android SDK:

```bash
npm run cap:open:android
```

The generated `android/` and `ios/` projects are platform build artifacts and must be created/synchronized with the corresponding native toolchain. This repository's GitHub-hosted Linux CI does not claim to compile an iOS app.

## Required iOS privacy descriptions

After generating `ios/`, add user-facing descriptions to `ios/App/App/Info.plist`:

- `NSMicrophoneUsageDescription`: explain that Lingivo uses the microphone for speaking practice and speech recognition.
- `NSSpeechRecognitionUsageDescription`: explain that Lingivo converts spoken practice into text.

The speech-recognition plugin documents these two iOS usage descriptions as required. Android permissions are handled by the plugin's native manifest.

## Capability boundaries

- Native file playback, native TTS and native speech recognition are connected through maintained Capacitor plugins.
- Native audio-file playback rate is not exposed by the selected native audio plugin. Rate control is therefore marked limited on native platforms; TTS rate remains supported.
- Raw audio recording is still unavailable in the native adapter. Speech recognition is available, but it is not represented as a saved recording.
- Physical Android/iOS builds, microphone permission prompts, audio output, background/foreground behavior and recognition quality still require device testing.
- Browser microphone/audio behavior also requires manual verification on supported browsers.

## Source fidelity

The approved `Lingivo-v51.html` remains unchanged. Its browser speech synthesis and speech recognition behaviors remain available on compatible web browsers, while the mobile runtime uses native Capacitor plugins.

## Verification

CI validates content extraction, lesson engine, audio service checks, TypeScript, ESLint and the Vite production build. These checks do not substitute for Android Studio/Xcode builds or physical-device tests.
