# Phase 11 — Quality assurance and comparison

## Purpose

This phase adds repeatable regression checks and a truthful acceptance record. It does not claim visual parity merely because CI passes. The approved source remains `public/Lingivo-v51.html`; its Git blob is `ba988599b094d9c22c65daeed22fd15316a1e312`.

## Automated checks

The phase-11 regression check verifies:

- The approved v51 HTML is byte-for-byte unchanged.
- The extraction report and lossless source catalog point to that exact source.
- The established extraction counts remain stable (lessons, exercises, stories, dialogues, vocabulary and related datasets).
- The source catalog retains the expected arrays and counts.
- The generated JSON file count agrees with the extraction report.

Existing CI checks continue to run content validation, lesson-engine checks, audio/auth/AI/platform-hardening checks, dependency audit, TypeScript, ESLint and production build.

These checks establish source integrity and selected code/data contracts. They do **not** prove every UI flow works or that the React UI is pixel-identical to the HTML reference.

## Manual visual and functional acceptance matrix

Run on deployed/test builds and record screenshots or screen recordings for each item. Compare against the approved v51 source at equivalent viewport sizes and states.

| Area | Required checks | Status |
|---|---|---|
| Startup | splash, loading, first render, error state | Manual verification required |
| Navigation | all tabs, back navigation, deep links, selected states | Manual verification required |
| Learning | levels, units, lesson list, lesson start/resume | Manual verification required |
| Lesson player | every step type, correct/incorrect answers, explanation, completion | Manual verification required |
| Stories | list, pages, translations, audio, quiz behavior | Manual verification required |
| Dialogues | categories, conversation lines, audio, navigation | Manual verification required |
| Practice/review | each exercise/game, spaced review, favorites and errors | Manual verification required |
| Progress/rewards | XP, streak, achievements, rewards, persistence | Manual verification required |
| Account | sign-up, sign-in, verification, reset, logout, session expiry | Requires configured Supabase |
| AI tutor | authenticated request, quota, unavailable/configuration errors | Requires deployed Edge Function and secrets |
| Audio | web browsers, Android device, iOS device; permissions and interruption | Device verification required |
| Responsive/RTL | small/large phones, tablet, desktop, keyboard and safe areas | Manual verification required |
| JSON extension | new lesson, existing/new unit, optional media, invalid file isolation | Automated contract plus manual UI verification |

## Known evidence and limitations at phase start

- Latest Phase 10 Web CI completed successfully, including extraction, content verification, prior phase checks, hardening verification, production dependency audit, TypeScript, ESLint and production build.
- Latest Phase 10 Android native build completed successfully.
- The iOS native job was cancelled. No successful iOS simulator build is evidenced by that run. It remains unverified and must be retried on a macOS runner.
- The current story reader explicitly indicates that story quiz interaction is not yet connected to the lesson exercise engine. This is a known functional gap, not a passing test.
- Browser-based screenshot comparison and physical-device testing have not been performed by this CI workflow.

## Acceptance rules

1. Do not mark a manual row complete without evidence from the target build.
2. Log every mismatch with screen, viewport/device, reproduction steps, expected v51 behavior, actual behavior and evidence.
3. Fix regressions on this phase branch and rerun the complete CI suite.
4. Keep iOS status separate from Android; do not infer one platform's result from the other.
5. Do not modify the v51 reference file to make comparisons pass.
6. Keep Phase 10 and earlier PRs unmerged unless the repository owner explicitly approves merging.

## Deferred work

- Retry the iOS simulator build on GitHub-hosted macOS and test on a physical iPhone when available.
- Complete screenshot-based visual comparison for every screen and modal.
- Exercise every feature end-to-end in a browser and on Android/iOS devices.
- Connect story quizzes to the common exercise engine and verify story quiz scoring/progress.
