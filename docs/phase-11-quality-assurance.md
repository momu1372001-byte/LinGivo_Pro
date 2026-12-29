# Phase 11 — Quality assurance and comparison

## Purpose

This phase adds repeatable regression checks and a truthful acceptance record. It does not claim visual parity merely because CI passes. The approved source remains `public/Lingivo-v51.html`; its Git blob is `ba988599b094d9c22c65daeed22fd15316a1e312`.

## Automated checks

The Phase 11 regression check verifies:

- The approved v51 HTML is byte-for-byte unchanged.
- The extraction report and lossless source catalog point to that exact source.
- Established extraction counts remain stable across lessons, exercises, stories, dialogues, vocabulary and related datasets.
- The source catalog retains the expected arrays and counts.
- The generated JSON file count agrees with the extraction report.

The CI pipeline also runs content validation, lesson-engine, audio/auth/AI/platform-hardening checks, production dependency audit, TypeScript, ESLint and production build.

These checks establish source integrity and selected code/data contracts. They do **not** prove every UI flow works or that the React UI is pixel-identical to the HTML reference.

## Latest verified CI evidence

Latest verified Phase 11 head for this report: `b64b2d1dbc93ed20017698b347e5bb2d965c1baa`.

- Web CI pull-request run [52477290262](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52477290262): **success**. Content extraction and verification, lesson/audio/auth/AI/platform checks, Phase 11 source-integrity regression, production dependency audit, TypeScript, ESLint and production build all passed.
- Native Mobile CI pull-request run [52477290282](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52477290282): **success**. Android debug compilation and iOS simulator compilation both passed, including Capacitor project generation, native plugin sync and iOS privacy descriptions.
- Web CI push run [52477281493](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52477281493): **success**.
- Native Mobile CI push run [52477281503](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52477281503): **success**. Android and iOS simulator build jobs passed.

The PR-triggered iOS job that had previously been queued/cancelled is now confirmed successful in run `52477290282`. This is a simulator build result, not physical-device certification.

## Manual visual and functional acceptance

The reproducible execution template is `docs/phase-11-manual-acceptance-protocol.md`. It contains test procedures, expected outcomes and evidence fields. At this report update, those manual cases remain **NOT RUN** unless explicitly marked blocked below. No screenshot comparison or end-to-end browser session has been claimed.

| Area | Required checks | Current status |
|---|---|---|
| Startup | splash, loading, first render, error state | Not run — requires deployed/test build |
| Navigation | all tabs, back navigation, deep links, selected states | Not run — requires deployed/test build |
| Learning and lesson player | units, lesson order, every step type, correct/incorrect answers, resume and completion | Not run — requires deployed/test build |
| Stories | list, pages, translations and available audio | Not run — source v51 has no quiz records |
| Dialogues | categories, conversation lines, translations, audio and navigation | Not run — requires deployed/test build |
| Practice/review | visible tools, favorites, difficult/error words and review behavior | Not run — requires deployed/test build |
| Progress/rewards | XP, streak, achievements, rewards and persistence | Not run — requires deployed/test build |
| Account | sign-up, sign-in, verification, reset, logout and session expiry | Blocked until Supabase is configured |
| AI tutor | authenticated request, quota and service-error states | Blocked until Edge Function and secrets are configured |
| Audio | supported desktop browsers and native permission/recognition flows | Browser checks not run; physical device checks deferred |
| Responsive/RTL/accessibility | phone, tablet, desktop, keyboard, focus and safe areas | Not run — requires deployed/test build |
| JSON extension | new lesson/unit, optional media and invalid-file isolation | Automated contracts pass; manual UI verification not run |

## Content integrity finding

The extracted v51 story JSON files contain no source-backed `quiz` records. The temporary UI-only quiz integration was removed rather than shipping an untestable feature or inventing questions and attributing them to v51. Story quizzes remain a content/product gap until approved quiz data is supplied.

## Remaining acceptance work

The following items are not proven by CI and must not be represented as passing:

- Open the current Phase 11 preview deployment and execute the manual protocol in a real browser; a successful Vercel deployment check alone is not browser acceptance.
- Capture equivalent v51/reference and rebuilt-app screenshots at matching viewport sizes; log and fix visual/interaction mismatches.
- Complete physical Android and iPhone testing. Native CI verifies simulator/debug builds, not hands-on device behavior.
- Configure Supabase and the AI Edge Function before live account and AI acceptance.
- Resolve the story-quiz content gap only through an approved source-backed content specification.
- Re-run CI after any fixes and preserve the v51 source hash.

## Acceptance rules

1. Do not mark a manual case complete without evidence from the target build.
2. Log every mismatch with case ID, screen, viewport/device, reproduction steps, expected v51 behavior, actual behavior and evidence.
3. Fix regressions on this phase branch and rerun the complete CI suite.
4. Keep simulator build evidence separate from physical-device evidence.
5. Do not modify the v51 reference file to make comparisons pass.
6. Keep Phase 10 and earlier PRs unmerged unless the repository owner explicitly approves merging.


## Full v51 parity inventory

The detailed source-to-React discrepancy inventory and screen/feature acceptance gates are maintained in [`docs/phase-11-v51-parity-matrix.md`](./phase-11-v51-parity-matrix.md). It is based on direct inspection of the approved `public/Lingivo-v51.html` source and the React implementation at the inspected Phase 11 baseline. No row is marked exact; visual and end-to-end acceptance remain unverified until paired browser/device evidence is recorded.


## Latest v51 shell implementation

- Latest commit at this update: `d1288438215d89b655f8b3343e1541951118c83c` (Phase 11 branch only).
- Implemented the five-tab shell, boot/wordmark, owl SVG states, three-step onboarding, `he1` profile persistence, and the source-backed Learn landing/path.
- The Learn path uses all 13 verified source-section L lesson records (`sourceIndex` 0–12) and all 65 dictionary words (`sourceOrder` 0–64); the day-indexed daily-word selection follows the v51 source rule.
- Web CI push run `52570635454`: **success**; Web CI PR run `52570642618`: **success** (content extraction/verification, TypeScript, ESLint and production build).
- Vercel check on this commit: **success**.
- Native Android/iOS acceptance is tracked separately; CI builds do not replace physical-device testing.
- Pixel parity and end-to-end screen acceptance remain **NOT RUN**; shell and Learn rows remain PARTIAL, not EXACT.
