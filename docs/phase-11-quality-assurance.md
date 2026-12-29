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

- Latest inspected code commit: `64cd1db28785a0d1f13a8f77b246e2e66a7e397c`.
- Latest parity-matrix documentation commit: `6efc4342922fdee2d88b4d19040207306962c098`.
- Web CI push run [52573246258](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52573246258) for code commit `16151094a997f8884cd08760dcaff71d74c3d27d`: **success**. Extraction, content verification, regression checks, dependency audit, TypeScript, ESLint and production build passed.
- Web CI pull-request run [52573256100](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52573256100) for code commit `16151094a997f8884cd08760dcaff71d74c3d27d`: **success**. The same Web CI job passed.
- Web CI push run [52573591505](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52573591505) and Web CI pull-request run [52573598128](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52573598128), both for the current QA-document predecessor commit `aec6cfa`: **success**. The full extraction, regression, dependency audit, TypeScript, ESLint and production-build jobs passed.
- Native Mobile CI push run [52573416773](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52573416773) for code commit `64cd1db`: Android debug build **success**; iOS remained queued. Native Mobile CI pull-request run [52573425715](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52573425715): Android compilation step **success** and cleanup was still running; iOS remained queued.
- For the later QA-document predecessor commit `aec6cfa`, Native Mobile CI push run [52573591410](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52573591410) and pull-request run [52573597912](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/52573597912) had Android at the debug compilation step and iOS queued at the last inspection. These jobs are not yet recorded as complete.
- Native CI results are simulator/debug build evidence only, not physical-device certification.

## Stories implementation update

The Stories workspace now includes:
- Source-backed story home and “My Space” tabs, A1–B2 filters, featured ordering and per-level completion progress.
- Story favorites and recently-read collections persisted in the existing `he1` state object without replacing unrelated fields.
- Story detail metadata, paragraph reading, translation visibility, font-size controls and paragraph audio actions.
- One-time reading completion reward of +15 XP and +5 coins.
- Premium story navigation to the existing premium screen.

This remains **PARTIAL**, not EXACT. Source scene artwork, exact reader/playback behavior and screenshot parity remain unverified. The source's `squiz()` handler dynamically derives build/listen exercises from story paragraph tokens; there are no static story `quiz` arrays. The dynamic source algorithm is not yet ported into the React session engine, so no quiz implementation or acceptance is claimed.

## Manual visual and functional acceptance

The reproducible procedures and evidence fields are in `docs/phase-11-manual-acceptance-protocol.md`. Unless evidence is attached and a case is explicitly marked PASS, the case remains NOT RUN.

| Area | Required checks | Current status |
|---|---|---|
| Startup | splash, loading, first render, error state | NOT RUN — browser acceptance required |
| Navigation | five tabs, nested routes, back navigation, selected states | NOT RUN — browser acceptance required |
| Learning | source path, node states, lesson lifecycle, every exercise type, rewards and resume | NOT RUN — browser acceptance required |
| Stories | home/My Space, levels, favorites, recent list, detail, reader, translation, font size, audio, completion rewards, quiz | Code subset implemented; full manual acceptance NOT RUN |
| Immerse/dialogues | topics, dialogue catalog, conversation turns, voice, hints, pause/resume, progress and rewards | NOT RUN — browser acceptance required |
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
