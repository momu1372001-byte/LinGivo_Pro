# Phase 11 — Quality assurance and source comparison

## Purpose and safety rules

This phase records repeatable regression evidence and the remaining acceptance gaps. The sole approved visual and behavioral reference remains `public/Lingivo-v51.html`, whose Git blob SHA is `ba988599b094d9c22c65daeed22fd15316a1e312`.

- Do not modify the approved reference file.
- Do not claim pixel parity or full functional equivalence from a successful build.
- Keep the Phase 11 pull request open as Draft until the repository owner explicitly approves a status change.
- Do not merge this PR or modify `main`.
- Do not invent missing source content or silently replace source behavior with a simplified substitute.

## Automated checks

The Phase 11 regression pipeline verifies the reference blob, extraction report, lossless source catalog, stable source counts, generated JSON totals and selected regression contracts. The Web CI also runs content extraction/validation, lesson-engine checks, audio/auth/AI/platform-hardening checks, production dependency audit, TypeScript, ESLint and production build.

A passing CI run establishes that those automated checks passed for its exact commit. It does not prove browser interaction, visual parity, microphone/audio behavior on devices, or end-to-end service configuration.

## Latest verified implementation evidence

- Latest inspected application/code branch commit: `c5b9f5856d680e4e60bbf95c57f1453029bea5e5`.
- Latest parity-matrix documentation commit at this inspection: `8d6bbdd5b8b1da420854e3b0032b7282950e5363`.
- Approved reference SHA remains `ba988599b094d9c22c65daeed22fd15316a1e312`.
- Web CI push run [52573246258](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52573246258) for code commit `16151094a997f8884cd08760dcaff71d74c3d27d`: **success**. Extraction, content verification, regression checks, dependency audit, TypeScript, ESLint and production build passed.
- Web CI pull-request run [52573256100](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52573256100) for code commit `16151094a997f8884cd08760dcaff71d74c3d27d`: **success**. The same Web CI job passed.
- Web CI push run [52580960721](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52580960721) and Web CI pull-request run [52580972040](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52580972040), both for application commit `c5b9f58`: **success**. Source extraction, content validation, lesson/audio/auth/AI/platform checks, Phase 11 source-integrity regression (56 roleplay worlds, 11 topics and all 100 dialogue-topic mappings), dependency audit, TypeScript, ESLint and production build all passed.
- Extraction inventory at `c5b9f58`: 56 interactive immersion worlds; 156 dialogue JSON files (100 standard + 56 interactive); 11 source topics; all 100 standard dialogues carry topic metadata; 227 generated content JSON files; 229 total generated JSON artifacts including source catalog and extraction report; 6,874 source strings.
- Vercel deployment check for `c5b9f58`: **success** (preview deployment completed).
- Native Mobile CI push run [52580960674](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52580960674) and pull-request run [52580972183](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52580972183): Android completed web asset build, Android project generation and plugin sync and was still in debug compilation; iOS remained queued at the last inspection. Do not claim native success for this branch head until both jobs report completion.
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

The React Immerse workspace now presents the source's **11 topic categories**, including the later-added “My Day” topic, with a lessons home, continue-learning card, first-three-per-topic previews and grouped dialogue browsing. Topic names, emoji and colors are carried through the JSON content files. It separately presents the 56 interactive worlds.

Each standard dialogue now opens a source-backed lesson detail with favorites/rating and five steps: scene/video, key phrases, audio, interactive lesson chat and quiz. The generated lesson chat follows the source partner mapping, five-color palette, alternating turns, keyword-overlap scoring, lesson progress and once-per-day reward rules. The quiz draws distractors only from other standard dialogue response lines and preserves first-try scoring and completion rewards.

The 56-world interactive chat view implements typed replies, source regex response matching, source generic replies, hints, speech input where browser-supported, speech output, translation reveal, trust progress, pause/resume in `he1.chp`, source star thresholds, and XP/coin/word/conversation counters. World cards display paused state and best stars and are ordered by proficiency level.

This remains **PARTIAL**, not EXACT. Exact source autoplay/500ms timing, C3 character animation, overlay styling, paused/favorites/review tabs, conversation management/deletion, separate `rpHTML()` roleplay exercise engine, daily challenge, and visual/browser acceptance are not complete. The 56-world chat runtime and lesson-generated chats are not substitutes for the separate source roleplay exercise system.

## Manual visual and functional acceptance

The reproducible procedures and evidence fields are in `docs/phase-11-manual-acceptance-protocol.md`. Unless evidence is attached and a case is explicitly marked PASS, the case remains NOT RUN.

| Area | Required checks | Current status |
|---|---|---|
| Startup | splash, loading, first render, error state | NOT RUN — browser acceptance required |
| Navigation | five tabs, nested routes, back navigation, selected states | NOT RUN — browser acceptance required |
| Learning | source path, node states, lesson lifecycle, every exercise type, rewards and resume | NOT RUN — browser acceptance required |
| Stories | home/My Space, levels, favorites, recent list, detail, reader, translation, font size, audio, completion rewards, quiz | Code subset implemented; full manual acceptance NOT RUN |
| Immerse/dialogues | 11 topics, lessons home, five-step lessons, 56 interactive worlds, lesson chats, quiz, voice, hints, pause/resume, progress and rewards | Code subset implemented; full manual acceptance NOT RUN |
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
