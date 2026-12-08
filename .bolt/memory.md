# Project memory

## Product intent & audience

- **Lingivo**: English-learning app, Arabic-first (default language Arabic, RTL layout, Tajawal font). Original source is a single large HTML file (`Lingivo-v51.html`), used strictly as reference data — never a runtime dependency. Alternate name "Hello English" appears in the original; naming unification unresolved.
- Multi-phase refactor into a modular Vite + React + TypeScript app; strict phase discipline: only the approved phase's work, implementation report per phase, explicit user approval before the next phase.
- Phase progression: Phase 1 (architecture/shell) done; Phase 3 (content architecture) done. Phase 4 = complete educational content extraction from the original HTML into JSON under `src/content/`, plus fidelity audit — **blocked: the source file `Lingivo-v51.html` is not present anywhere in the project**; user asked to upload it or provide its path. Do not fabricate substitute/mock content.

## Brand personality & voice

- Brand colors: green #00d68f, purple #8a55d9, pink #e8369f. Logo uses Lucide icons.

## Visual design & UX direction

- Navigation model from original HTML: bottom tabs + stacked modal screens; custom router reproduces this (screen stack for modals, back navigation).
- Design tokens in Tailwind theme (colors, Tajawal) plus `src/styles/tokens/tokens.ts` for typed non-CSS use.

## Decisions, constraints & rationale

- Stack: Vite + React, TypeScript strict (ES2020 lib target — affects available APIs like `ErrorOptions`), Tailwind, lucide-react only for icons; no extra UI/icon/theme/test-runner packages unless necessary. `@/` path alias → `src/`.
- Architecture layers: `app/` (shell, router, config), `core/`, `components/` (incl. owl mascot), `features/` (onboarding, auth, home, learning, lessons, exercises, vocabulary, stories, dialogues, speaking, listening, pronunciation, review, practice, progress, achievements, rewards, profile, settings, premium), `content/`, `services/` (supabase, ai, audio, speech, storage, analytics, notifications), `state/`, `assets/`, `styles/`.
- Custom lightweight router in-house (`RouterProvider`/`useRouter`/`routes.ts`) — no router dependency.
- Central config in `app/configuration/appConfig.ts`: app name, default language, Supabase via env vars, AI disabled, premium simulated. Supabase client activates only when env vars set; UI never touches it directly.
- Phase 3 content architecture (complete, must not be replaced/duplicated):
  - `content/schemas/`: typed entities (units, lessons, vocabulary, stories, dialogues, media references) with metadata bag for extensions; validation reports errors without throwing; unsupported schema versions rejected.
  - `content/manifest/registry.ts`: unit→lesson attachment by stable IDs, orphan policy, level grouping, duplicate detection, ordering preserved.
  - `content/manifest/loader.ts`: automatic local JSON discovery (new valid files appear without code changes); excludes `__test__` fixtures from production; optional remote manifest mode. Manually maintained `index.json` is optional/supplementary only — never a discovery dependency.
  - `content/manifest/ContentProvider.tsx`: loading/ready/error state, single content-loading system.
  - `scripts/verify-content.ts` + `npm run verify-content`: Node harness (no test runner), 18 checks; Node JSON imports need `with { type: 'json' }`, direct-loaded TS modules need explicit `.ts` extensions.
- Phase 4 constraints (user-specified): all migrated JSON goes into existing `src/content/{units,lessons,vocabulary,stories,dialogues}/`; no competing root `content/` dir; preserve original text/IDs/ordering/answers/explanations/media refs exactly (no rewriting or normalization); avoid one huge file and excessive fragmentation; exercises/quizzes live inside lesson JSON if lesson-attached, otherwise minimal schema/discovery extensions with backward compatibility and documentation; report missing/broken/external asset references rather than substituting placeholders; post-migration automated fidelity audit vs. HTML source with detailed discrepancy report (counts, missing, duplicates, invalid refs, unresolved assets, unsupported structures); never claim 100% migration unless proven.
- Verification gate per phase: typecheck, build, lint, content verification all pass (currently 0 errors; 1 pre-existing cosmetic lint warning re: hook+provider in one file, left intentionally). Report failures exactly; do not hide or bypass.
- Root `README.md` documents directory responsibilities; empty directories are intentional placeholders per phase.

## Open questions & assumptions

- Source file `Lingivo-v51.html` missing from project — Phase 4 awaiting upload or correct path.
- App name: "Lingivo" vs "Hello English" — unresolved.
- Auth: Supabase auth with guest mode — undecided; Supabase env vars not yet provided.
- Premium stays simulated; AI integrations disabled until their phase — assumed acceptable.
- Whether original HTML contains standalone exercises/quizzes (vs. lesson-attached) — unknown until source is inspected.