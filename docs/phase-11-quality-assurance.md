# Phase 11 — Quality assurance and source comparison

## Purpose and safety rules

This phase records repeatable regression evidence and the remaining acceptance gaps. The sole approved visual and behavioral reference remains `public/Lingivo-v51.html`, whose Git blob SHA is `ba988599b094d9c22c65daeed22fd15316a1e312`.

- Do not modify the approved reference file.
- Do not claim pixel parity or full functional equivalence from a successful build.
- Keep the Phase 11 pull request open as Draft until the repository owner explicitly approves a status change.
- Do not merge this PR or modify `main`.
- Do not invent missing source content or silently replace source behavior with a simplified substitute.

## Release acceleration checkpoint — 2026-12-29

The inspected application head for this checkpoint is `eb63eb977e5498011c5db76693023fc0086f3ba4` on `phase-11/quality-assurance-comparison`.

Latest CI evidence for this exact head:
- Web CI push run [52597057022](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52597057022): **success**.
- Web CI pull-request run [52597068301](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52597068301): **success**.
- Android debug build in push run [52597057051](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52597057051): **success**.
- Android debug build in pull-request run [52597068318](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52597068318): **success**.
- iOS simulator jobs in both native runs remain **queued** at this checkpoint. No iOS result is inferred from earlier runs.

The current implementation has meaningful Immersion code-level parity work, including source-backed 56-world content, lesson flows, audio/speech service adapters and lifecycle regression guards. This does not close the broader release gaps: several Train and Me experiences remain incomplete, story quiz generation is not ported, and manual browser/device acceptance has not been recorded.

**Release decision:** do not describe this head as a finished public release. Prioritize a bounded release-candidate pass: resolve CI, run the manual acceptance protocol on the deployed preview, fix only reproducible launch-blocking defects, and explicitly defer non-blocking parity work to post-launch updates. Keep this PR Draft and unmerged until owner approval.

## Automated checks

The Phase 11 regression pipeline verifies the reference blob, extraction report, lossless source catalog, stable source counts, generated JSON totals and selected regression contracts. The Web CI also runs content extraction/validation, lesson-engine checks, audio/auth/AI/platform-hardening checks, production dependency audit, TypeScript, ESLint and production build.

A passing CI run establishes that those automated checks passed for its exact commit. It does not prove browser interaction, visual parity, microphone/audio behavior on devices, or end-to-end service configuration.

## Latest verified implementation evidence

- Latest application implementation commit: `a9f0a352b418d053ddcf7ab800c4842c5f7b6186` (source-aligned immersion completion and daily XP accounting).
- Latest inspected branch head for the release acceleration checkpoint: `eb63eb977e5498011c5db76693023fc0086f3ba4`. The parity matrix still requires a full re-audit before any final percentage is published.
- Manual acceptance protocol remains `da648042de3b1c6d0ec7bc5c74dbb0312963f139`; no manual browser or physical-device acceptance is claimed.
- Approved reference SHA remains `ba988599b094d9c22c65daeed22fd15316a1e312`.
- Latest Web CI push run [52591221612](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52591221612) and pull-request run [52591229893](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52591229893), both for `07ee53b`: **success**. Extraction, regression guard, dependency audit, TypeScript, ESLint and production build passed.
- Latest Native Mobile CI push run [52591221540](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52591221540) and pull-request run [52591229917](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52591229917), both for `07ee53b`: Android debug build **success**; iOS remained **queued** at the latest inspection. No iOS build success is claimed.
- The current PR remains open as Draft and unmerged.
- Web CI push run [52573246258](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52573246258) for code commit `16151094a997f8884cd08760dcaff71d74c3d27d`: **success**. Extraction, content verification, regression checks, dependency audit, TypeScript, ESLint and production build passed.
- Web CI pull-request run [52573256100](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52573256100) for code commit `16151094a997f8884cd08760dcaff71d74c3d27d`: **success**. The same Web CI job passed.
- Web CI push run [52582588440](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52582588440) and Web CI pull-request run [52582599793](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52582599793), both for branch head `15e080e`: **success**. Content extraction, source-integrity regression, dependency audit, TypeScript, ESLint and production build passed.
- Extraction inventory at implementation commit `87ce827`: 56 interactive immersion worlds; 156 dialogue JSON files (100 standard + 56 interactive); 11 source topics; all 100 standard dialogues carry topic metadata; 227 generated content JSON files; 229 total generated JSON artifacts including source catalog and extraction report; 6,874 source strings.
- Vercel deployment check for branch head `15e080e`: **success** (preview deployment completed).
- Web CI push run [52590109442](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52590109442) and pull-request run [52590118116](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52590118116), both for `5b9f308`: **success**. Extraction, content verification, source-integrity regression, dependency audit, TypeScript, ESLint and production build all passed.
- The Vercel Preview Comments check for `5adf0f6` reports **success**; this earlier preview check is not a substitute for visual or manual browser acceptance and is not claimed as a fresh deployment check for `5b9f308`.
- Native Mobile CI push run [52590109456](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52590109456) and pull-request run [52590118123](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52590118123), both for `5b9f308`: Android debug compilation was **in progress** and iOS was **queued** at the last inspection. No native success is claimed for this commit.
- The follow-up documentation commit `e439bc6` also passed Web CI on push run [52589275432](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52589275432) and pull-request run [52589278823](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52589278823). Its Android build was still in progress and iOS queued at the last inspection.
- An intermediate chat-overlay JSX replacement failed TypeScript validation; the pause handler and component boundary were reconstructed, and the corrected `5adf0f6` commit passed both Web CI paths.
- Native CI results are simulator/debug build evidence only, not physical-device certification.

## Stories implementation update

The Stories workspace now includes:
- Source-backed story home and “My Space” tabs, A1–B2 filters, featured ordering and per-level completion progress.
- Story favorites and recently-read collections persisted in the existing `he1` state object without replacing unrelated fields.
- Story detail metadata, paragraph reading, translation visibility, font-size controls and paragraph audio actions.
- One-time reading completion reward of +15 XP and +5 coins.
- Premium story navigation to the existing premium screen.

This remains **PARTIAL**, not EXACT. Source scene artwork, exact reader/playback behavior and screenshot parity remain unverified. The source's `squiz()` handler dynamically derives build/listen exercises from story paragraph tokens; there are no static story `quiz` arrays. The dynamic source algorithm is not yet ported into the React session engine, so no quiz implementation or acceptance is claimed.

## Immersion implementation update

The extraction pipeline now preserves all **56** source-backed `CHATS` worlds, including the three base worlds, three explicit assignments and the six data-builder blocks. Each world is emitted as its own JSON content file with the original `sourceData`, including turns, translations, suggestions, response patterns, mission, character, speech pitch, colors and completion text.

The React Immerse workspace now presents the source's **four main tabs** (lessons, paused, favorites and review), the **11 topic categories** including the later-added “My Day”, a lessons home with continue-learning and first-three-per-topic previews, all 56 interactive worlds, and the daily challenge progress/reward card. Topic names, emoji and colors are carried through the JSON content files. The paused tab restores lesson and world conversations and supports deleting an individual paused record; favorites and learned-word review are also wired to source state.

Each standard dialogue opens a source-backed lesson detail with favorites/rating and five steps: scene/video, key phrases, audio, interactive lesson chat and quiz. The generated lesson chat follows the source partner mapping, five-color palette, alternating turns, keyword-overlap scoring, lesson progress and once-per-day reward rules. The quiz draws distractors only from other standard dialogue response lines and preserves first-try scoring and completion rewards.

The 56-world interactive chat view implements typed replies, source regex response matching, source generic replies, hints, speech input where browser-supported, speech output, translation reveal, trust progress, pause/resume in `he1.chp`, source star thresholds, and XP/coin/word/conversation counters. World cards display paused state and best stars and are ordered by proficiency level.

Follow-up source-parity corrections through `a079c14`:
- Restore the source's 900 ms initial bot prompt delay and 900 ms reply delay, including a visible typing indicator and blocking new input while the bot is responding.
- Restore automatic speech for the first bot prompt and the last bot message when resuming a saved chat. Resume speech does not automatically start microphone capture.
- Match the source chat speech rate exactly: `.92` normally and `.65` when the persisted `he1.sl` slow-speech toggle is enabled. The separate `he1.ps` pace cycle belongs to the lesson playback and dormant roleplay exercise helpers, not the chat engine.
- Restore the source coaching tip for replies shorter than three words, cancel active speech when microphone recognition starts, and retain call-mode progression when speech synthesis is unavailable.
- Derive the generated lesson-chat palette from original dialogue order (`dialogue.order`), matching the source `IMM.indexOf(d)` ordering rather than a level-sorted list.
Lesson scene/audio follow-ups through `9d4aca5` restore automatic line-by-line playback, source 500 ms inter-line gaps, pause/resume/previous/next/replay controls, source speech pitch and pace selection (`he1.ps`, overridden by slow speech `he1.sl`), source C3 character animation keyframes and the 14-bar audio waveform.
Chat UI follow-ups through `5adf0f6` port the full-screen source overlay, floating scene icons, character/status header, mission/trust bar, source-style message bubbles, audio/translation controls, hint panel, call and slow-speech controls, automatic scroll-to-latest, and safe-area-aware input footer. Pausing preserves the original `he1.chp` session shape.
Lesson overlay follow-ups through `3485c9b` port the full-screen video/audio overlay, safe-area-aware top/bottom padding, source-style circular previous/pause/next controls, scene caption and waveform placement.
A final lifecycle correction in `5b9f308` prevents delayed call-mode speech callbacks from reopening microphone recognition after the conversation is closed or paused.
A reward-accounting correction in `a9f0a35` keeps the source +20 completion bonus in lifetime XP only; the daily XP counter now receives answer XP and the source lesson-progress bonus only. Regression guard added in `109fa62`.
These are code-level parity improvements only; browser speech, microphone and visual behavior have not been manually accepted.
This remains **PARTIAL**, not EXACT. Fine-grained visual matching, remaining saved-state edge cases, paired screenshot/browser acceptance and physical-device audio acceptance remain incomplete. The separate `rpHTML()` helper set is present in the reference source but its `rpstart` action has no visible caller in the inspected UI; it is tracked as UNVERIFIED rather than inventing a new navigation entry point. The 56-world chat runtime and lesson-generated chats are not substitutes for that separate dormant helper set.

## Manual visual and functional acceptance

The reproducible procedures and evidence fields are in `docs/phase-11-manual-acceptance-protocol.md`. Unless evidence is attached and a case is explicitly marked PASS, the case remains NOT RUN.

| Area | Required checks | Current status |
|---|---|---|
| Startup | splash, loading, first render, error state | NOT RUN — browser acceptance required |
| Navigation | five tabs, nested routes, back navigation, selected states | NOT RUN — browser acceptance required |
| Learning | source path, node states, lesson lifecycle, every exercise type, rewards and resume | NOT RUN — browser acceptance required |
| Stories | home/My Space, levels, favorites, recent list, detail, reader, translation, font size, audio, completion rewards, quiz | Code subset implemented; full manual acceptance NOT RUN |
| Immerse/dialogues | four tabs, 11 topics, lessons home, five-step lessons, 56 interactive worlds, lesson chats, quiz, voice, hints, pause/resume, favorites, review and daily challenge | Code subset implemented; full manual acceptance NOT RUN |
| Train/review | training catalog, flashcards, spaced repetition, due queue and mastery | NOT RUN — browser acceptance required |
| Me/rewards | profile, stats, streak, achievements, coins, shop and chest | NOT RUN — browser acceptance required |
| Account | sign-up, sign-in, verification, reset, logout and session expiry | BLOCKED until Supabase is configured |
| AI tutor | authenticated request, quota and service-error states | BLOCKED until Edge Function and secrets are configured |
| Audio | supported desktop browsers and native permission/recognition flows | NOT RUN — physical-device checks deferred |
| Responsive/RTL/accessibility | phone, tablet, desktop, keyboard, focus, safe areas and reduced motion | NOT RUN — paired viewport checks required |
| JSON extension | add new content files, invalid-file isolation and ordering | Automated contracts pass; manual UI verification NOT RUN |

## Remaining acceptance work

1. Check Web CI and Native Mobile CI for the exact latest branch head after the latest code and documentation commits.
2. Deploy a preview from the current Phase 11 branch and run the manual acceptance protocol in a real browser.
3. Capture paired screenshots from the approved v51 reference and React implementation at matching viewport, scale, theme and app state; record and repair every material mismatch.
4. Test all tab navigation and state transitions end to end.
5. Port the source story quiz generation algorithm and connect it to the React session engine without changing source question semantics.
6. Complete physical Android and iPhone testing. Native CI builds do not replace hands-on device testing.
7. Configure Supabase and the AI Edge Function before live account and AI acceptance.
8. Re-run the complete CI suite after every repair batch and verify the reference SHA remains unchanged.

## Acceptance rules

- Do not mark a manual case complete without reproducible evidence from the target build.
- Record case ID, screen, viewport/device, reproduction steps, expected v51 behavior, actual behavior and evidence.
- Keep simulator-build evidence separate from physical-device evidence.
- Keep all parity rows PARTIAL, BLOCKED or UNVERIFIED until the relevant evidence supports a status change.
- Do not merge this PR, change it from Draft, or modify `main` without explicit approval.

## Full source-to-React inventory

The detailed discrepancy inventory and acceptance gates are maintained in [`docs/phase-11-v51-parity-matrix.md`](./phase-11-v51-parity-matrix.md). It is based on direct inspection of the approved HTML source and current React implementation. No parity row is marked EXACT.
