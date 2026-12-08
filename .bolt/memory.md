# Project memory

## Product intent & audience

- **Lingivo**: English-learning app, Arabic-first (default language Arabic, RTL layout, Tajawal font). Originally a single large HTML file (`Lingivo-v51.html`) used strictly as reference — never a runtime dependency. Alternate name "Hello English" appears in the original; naming unification unresolved.
- Multi-phase refactor into a modular Vite + React + TypeScript app; strict phase discipline: only the approved phase's work, implementation report per phase, wait for explicit approval before the next phase.
- Phase progression: Phase 1 (architecture/shell) done; Phase 3 (content architecture) done. Next: Phase 4 — complete educational content extraction and JSON migration (not started, awaiting user approval).

## Brand personality & voice

- Brand colors: green #00d68f, purple #8a55d9, pink #e8369f. Logo uses Lucide icons.

## Visual design & UX direction

- Navigation model from original HTML: bottom tabs + stacked modal screens; custom router reproduces this (screen stack for modals, back navigation).
- Design tokens in Tailwind theme (colors, Tajawal) plus `src/styles/tokens/tokens.ts` for typed non-CSS use.

## Decisions, constraints & rationale

- Stack: Vite + React, TypeScript strict (ES2020 lib target — affects available APIs like `ErrorOptions`), Tailwind, lucide-react only for icons; no extra UI/icon/theme/test-runner packages unless necessary. `@/` path alias → `src/`.
- Architecture layers: `app/` (shell, router, config), `core/`, `components/` (incl. owl mascot), `features/` (onboarding, auth, home, learning, lessons, exercises, vocabulary, stories, dialogues, speaking, listening, pronunciation, review, practice, progress, achievements, rewards, profile, settings, premium), `content/`, `services/` (supabase, ai, audio, speech, storage, analytics, notifications), `state/`, `assets/`, `styles/`.
- Custom lightweight router in-house (`RouterProvider`/`useRouter`/`routes.ts`) — no router dependency, matches original UX.
- Central config in `app/configuration/appConfig.ts`: app name, default language, Supabase via env vars, AI disabled, premium simulated.
- Supabase client activates only when env vars set; UI never touches it directly.
- Phase 3 content architecture (complete):
  - `content/schemas/`: typed entities (units, lessons, vocabulary, stories, dialogues, media references) with a metadata bag for future extensions; validation reports errors without throwing; unsupported schema versions rejected for both units and lessons.
  - `content/manifest/registry.ts`: unit→lesson attachment by stable IDs, orphan policy, level grouping, duplicate detection, ordering preserved.
  - `content/manifest/loader.ts`: automatic local JSON discovery (new valid unit/lesson files appear without code changes); excludes `__test__` fixture dirs from production; optional remote manifest mode; no hardcoded filenames.
  - `content/manifest/ContentProvider.tsx`: loading/ready/error state, exposes resolved registry; single content-loading system.
  - `scripts/verify-content.ts` + `npm run verify-content`: Node-based harness (no test runner dependency), 18 checks covering validation, registry, relationships, duplicates, ordering, orphans, media refs, extensibility.
- Content lives as JSON separate from UI code; no hardcoded lesson lists; no circular dependencies; empty directories are intentional placeholders per phase.
- Root `README.md` documents directory responsibilities.
- Node JSON imports in scripts require `with { type: 'json' }`; direct-loaded TS modules need explicit `.ts` extensions (tsconfig allows).
- Verification gate per phase: typecheck, build, lint, and content verification all pass (currently 0 errors; 1 pre-existing cosmetic lint warning re: hook+provider in one file, left intentionally).

## Open questions & assumptions

- App name: "Lingivo" vs "Hello English" — unresolved.
- Auth: Supabase auth with guest mode — undecided; Supabase env vars not yet provided.
- Premium stays simulated; AI integrations disabled until their phase — assumed acceptable.
- Content folders currently hold only test fixtures; real content migration is Phase 4 (pending user approval).