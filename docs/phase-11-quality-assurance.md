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
| Stories | list, pages, translations, audio | Manual verification required; source v51 has no quiz records |
| Dialogues | categories, conversation lines, audio, navigation | Manual verification required |
| Practice/review | each exercise/game, spaced review, favorites and errors | Manual verification required |
| Progress/rewards | XP, streak, achievements, rewards, persistence | Manual verification required |
| Account | sign-up, sign-in, verification, reset, logout, session expiry | Requires configured Supabase |
| AI tutor | authenticated request, quota, unavailable/configuration errors | Requires deployed Edge Function and secrets |
| Audio | web browsers, Android device, iOS device; permissions and interruption | Device verification required |
| Responsive/RTL | small/large phones, tablet, desktop, keyboard and safe areas | Manual verification required |
| JSON extension | new lesson, existing/new unit, optional media, invalid file isolation | Automated contract plus manual UI verification |

## Verification evidence and remaining limitations

Latest completed Phase 11 pull-request workflow results for head commit `d84f8e7a33a32fb833a9fe53986a6a5065350fb8`:

- Web CI run `52464638737`: **success**. Extraction, content verification, lesson/audio/auth/AI/platform checks, Phase 11 source-integrity regression, dependency audit, TypeScript, ESLint and production build passed.
- Native Mobile CI run `52464638759`: **success**. Android native shell/plugin build and iOS native shell/plugin build both passed.

Inspection of the extracted story JSON files found no source-backed `quiz` records. The temporary quiz UI integration was therefore removed rather than shipping an untestable, dormant feature or inventing questions and attributing them to v51. The current acceptance scope covers the story list, pages, translations and audio; story quizzes remain a content/product gap until approved quiz data is supplied.

The following items remain unverified by CI and must not be represented as passing:

- Browser-based screenshot comparison and end-to-end manual acceptance, including story quiz selection, feedback, progression, final score and retry.
- Physical Android or iPhone device testing (the jobs above verify native builds, not hands-on device behavior).
- Account and AI end-to-end acceptance still require the configured Supabase project, deployed Edge Function and secrets.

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
- Define and approve source-backed story quiz content before implementing and testing story quiz interactions; do not fabricate quiz records from the v51 reference.
