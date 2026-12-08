# Lingivo

Lingivo is an English-learning application. This document explains the architecture and where each concern lives.

## Where is each concern?

- **Home screen** — `src/features/home/` (screens arrive in the feature-migration phases).
- **Lesson logic** — `src/features/lessons/`.
- **Exercise type registration** — `src/features/exercises/`; exercise content data in `src/content/exercises/`.
- **JSON content loading** — `src/content/manifest/` with schemas in `src/content/schemas/`; unit, lesson, vocabulary, story and dialogue data live under their matching `src/content/` subdirectory.
- **New units and lessons** — add JSON files under `src/content/units/` and `src/content/lessons/`, then register them in the manifest.
- **Audio functionality** — `src/services/audio/`; speech recognition and synthesis in `src/services/speech/`.
- **Authentication** — `src/features/authentication/`; it uses the shared Supabase client (below).
- **Supabase configuration** — `src/services/supabase/client.ts`, reading `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the environment; configuration is centralized in `src/app/configuration/appConfig.ts`.
- **AI integrations** — `src/services/ai/` (disabled until the AI phase; see `appConfig.features.aiEnabled`).
- **User progress storage** — `src/state/stores/` with persistence adapters in `src/state/persistence/`.

## Directory responsibilities

| Directory | Responsibility |
| --- | --- |
| `src/app` | Application shell, routing, providers, centralized configuration. |
| `src/core` | Framework-independent constants, types, errors, utilities, validation. |
| `src/components` | Shared UI: common, layout, navigation, feedback, owl character. |
| `src/features` | One self-contained module per product feature (components, hooks, services, types live inside each feature). |
| `src/content` | Educational content as JSON-manageable data, never embedded in UI. |
| `src/services` | External concerns: API, Supabase, AI, audio, speech, storage, analytics, notifications. |
| `src/state` | Global stores and persistence adapters for genuinely shared state. |
| `src/assets` | Static images, icons, animations, fonts, sounds. |
| `src/styles` | Design tokens, themes, global CSS. |

## Rules

- Features depend on `core`, `components`, `services` and `content` — never the reverse.
- No circular dependencies between modules.
- Presentation and business logic are separated; business logic lives outside UI components.
- Educational content is data, not code.
- No real payment processing; premium remains simulated until a payments phase.

## Scripts

- `npm run dev` — start the dev server.
- `npm run build` — production build.
- `npm run typecheck` — TypeScript check.
- `npm run lint` — ESLint.
