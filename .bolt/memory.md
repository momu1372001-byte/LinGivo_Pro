# Project memory

## Product intent & audience

- **Lingivo**: English-learning app originally a single large HTML file (`Lingivo-v34.html`), now being rebuilt as a modular Vite + React + TypeScript application. The original HTML is the reference for all functionality and visual behavior — not a runtime engine.
- Multi-phase refactor; phase discipline is explicit: only the approved phase's work is done, no feature migration "by directory creation," implementation reports required, wait for approval between phases.
- App is Arabic-first: default language Arabic, RTL layout, Tajawal font. Original HTML shows an alternate name "Hello English" alongside "Lingivo" — naming unification is an unresolved decision.

## Brand personality & voice

- Brand colors: green #00d68f, purple #8a55d9, pink #e8369f. Logo uses Lucide icons.

## Visual design & UX direction

- Original HTML's navigation model: bottom tabs + stacked modal screens; the custom router reproduces this (screen stack for modals, back navigation).
- Design tokens live in Tailwind theme (colors, Tajawal font) plus `src/styles/tokens/tokens.ts` for typed non-CSS use.

## Decisions, constraints & rationale

- Stack: Vite + React, TypeScript strict, Tailwind, lucide-react only for icons; no extra UI/icon/theme packages unless necessary. `@/` path alias → `src/`.
- Architecture layers: `app/` (shell, router, config), `core/` (types, constants, utils), `components/` (common, layout, navigation, feedback, owl), `features/` (onboarding, auth, home, learning, lessons, exercises, vocabulary, stories, dialogues, speaking, listening, pronunciation, review, practice, progress, achievements, rewards, profile, settings, premium), `content/` (manifest, schemas, units, lessons, vocabulary, stories, dialogues, exercises, media), `services/` (api, supabase, ai, audio, speech, storage, analytics, notifications), `state/` (stores, persistence), `assets/`, `styles/`.
- Custom lightweight router built in-house (`RouterProvider`/`useRouter`/`routes.ts`) rather than adding a router dependency — matches the original tab+modal UX and honors the no-unneeded-dependencies rule.
- Central config in `app/configuration/appConfig.ts`: app name, default language, Supabase settings from env vars, AI disabled, premium simulated (no real payment).
- Supabase client (`services/supabase/client.ts`) created only when env vars are set; UI never touches Supabase directly; currently runs in a safe "not configured" state.
- Educational content is separated from app code (JSON content under `content/`); presentation separated from business logic; shared logic in shared modules; no circular dependencies; global state kept minimal.
- Empty directories are placeholders by design — files only appear in their migration phase (no meaningless files rule).
- Root `README.md` documents directory responsibilities and answers the "where is X" questions.
- Verification gate per phase: build, typecheck, and lint must pass (currently 0 errors/warnings); report created files and each module's responsibility.

## Open questions & assumptions

- App name: "Lingivo" vs "Hello English" — unresolved (Phase 1 open decision).
- Auth approach: Supabase auth with a guest mode — undecided.
- Premium remains simulated; AI integrations remain disabled until their phase — assumed acceptable unless user says otherwise.
- Next phase (pending approval): extracting educational content from the original HTML into JSON under `content/`.
- Supabase env vars not yet provided/exposed; client is written to activate once they exist.