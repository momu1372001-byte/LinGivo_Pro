# Lingivo Architecture

> Status: architecture baseline for the migration from the approved `Lingivo-v51.html` reference.
> This document describes the target boundaries and the current implementation honestly. A documented target is not evidence that a feature has already been implemented.

## 1. Product and source-of-truth rules

- The approved product reference is `public/Lingivo-v51.html`.
- The reference is for behavioral, content, and visual comparison only. It must not become a runtime dependency of the rebuilt application.
- React + TypeScript + Vite remain the application stack. Do not replace the stack without a documented technical reason and an explicit migration decision.
- The application is a modular monolith: one deployable frontend, separated into feature modules and shared infrastructure.
- Educational content is data-driven. Content files, schemas, loaders, and renderers are separate concerns.
- Arabic and RTL are first-class requirements. English learning content must coexist with Arabic UI and translations.
- External secrets must never be shipped in browser code. Only public client configuration may use `VITE_*` variables.

## 2. Current implementation versus target

The repository currently contains a small application shell, a route registry, an initial content schema/registry/loader, Supabase client initialization, and shared styling tokens. The full v51 feature set has not yet been rebuilt.

The following are target architecture boundaries, not claims of completed implementation:

- Feature screens and feature-specific workflows.
- Shared UI components and application layout.
- User state and persistence adapters.
- Audio, speech, AI, analytics, notifications, and storage services.
- Native Android/iOS adapters or a native wrapper.
- Production content packs extracted and verified against v51.

## 3. Target source layout

The layout below is the intended destination. Existing files should be moved only when imports, tests, and build configuration can be updated atomically. Avoid mass directory creation or moving files merely to match a diagram.

```text
src/
├── app/                         # Composition root, providers, routing, app config
│   ├── configuration/
│   ├── providers/
│   └── router/
├── core/                        # Framework-agnostic types, errors, utilities, validation
│   ├── constants/
│   ├── errors/
│   ├── types/
│   └── utilities/
├── components/                  # Reusable UI with no feature ownership
│   ├── common/
│   ├── layout/
│   ├── navigation/
│   ├── feedback/
│   └── owl/
├── features/                    # Product capabilities and user workflows
│   ├── onboarding/
│   ├── authentication/
│   ├── home/
│   ├── learning/
│   ├── lessons/
│   ├── exercises/
│   ├── vocabulary/
│   ├── stories/
│   ├── dialogues/
│   ├── speaking/
│   ├── listening/
│   ├── pronunciation/
│   ├── review/
│   ├── practice/
│   ├── progress/
│   ├── achievements/
│   ├── rewards/
│   ├── profile/
│   ├── settings/
│   └── premium/
├── content/                     # Content schemas, manifests, packs, and media references
│   ├── manifest/
│   ├── schemas/
│   ├── units/
│   ├── lessons/
│   ├── vocabulary/
│   ├── stories/
│   ├── dialogues/
│   └── media/
├── services/                    # External systems and platform capabilities
│   ├── api/
│   ├── supabase/
│   ├── ai/
│   ├── audio/
│   ├── speech/
│   ├── storage/
│   ├── analytics/
│   └── notifications/
├── state/                       # Domain state and persistence orchestration
│   ├── stores/
│   └── persistence/
├── assets/                      # Bundled static assets only
│   ├── images/
│   ├── icons/
│   ├── animations/
│   ├── fonts/
│   └── sounds/
└── styles/                      # Global styles, tokens, themes
    ├── tokens/
    ├── themes/
    └── global/
```

## 4. Dependency direction

Use this dependency direction:

1. `app` composes the application and may depend on features, components, services, state, and content.
2. `features` own user workflows. A feature may use shared components, core utilities, typed content interfaces, state interfaces, and service contracts.
3. `components` are reusable presentation primitives. They must not import feature implementations.
4. `services` implement external or platform capabilities behind typed interfaces. They must not import React screens.
5. `content` owns content contracts, validation, discovery, and registry logic. It must not depend on UI components.
6. `state` owns domain state and persistence coordination. It must not become a dumping ground for unrelated UI state.
7. `core` must remain the most reusable layer and must not import app, feature, or UI modules.

Avoid circular imports. Feature-to-feature communication should use explicit public APIs, shared domain contracts, or app-level orchestration rather than importing another feature's internal files.

## 5. Feature module convention

A feature should be created only when there is real functionality to place in it. A typical feature may use:

```text
features/<feature>/
├── components/       # Feature-owned UI
├── hooks/            # Feature-specific React hooks
├── services/         # Feature orchestration, not global infrastructure
├── types/            # Feature-specific types
├── utils/            # Feature-specific pure helpers
└── index.ts          # Deliberate public API, when useful
```

Do not create every subfolder automatically. Keep small features small. Keep domain logic out of page components.

## 6. Content architecture boundaries

The content pipeline has four separate responsibilities:

- **Schema:** defines supported content shapes and schema versions.
- **Validation:** validates untrusted JSON and reports actionable issues.
- **Discovery/loading:** finds bundled or remote files and loads only what is required.
- **Registry/resolution:** validates identity, ordering, and relationships such as lesson-to-unit.

Content entities must have stable IDs and explicit ordering. Media is referenced by structured metadata, not hard-coded into presentation components. Adding a supported content item must not require editing a screen component.

A remote manifest may allow content updates without rebuilding the frontend. Bundled JSON requires a rebuild and redeployment. These are distinct supported delivery modes and must be documented accurately.

## 7. Service boundaries

- `supabase`: public client initialization and typed data access. Never expose a service-role key.
- `audio`: playback, queueing, pause/resume, speed, caching, and platform adapter selection.
- `speech`: microphone permissions, recording, speech-to-text, and text-to-speech capability contracts.
- `ai`: provider-neutral client contracts and feature orchestration. Secret provider keys remain server-side.
- `storage`: local and remote asset/data persistence abstractions.
- `analytics` and `notifications`: optional integrations with explicit configuration and graceful unavailable states.

A service must report whether a capability is unavailable or unconfigured; it must not simulate successful external work.

## 8. State and persistence

Separate:
- Ephemeral interface state (open dialog, current tab, transient animation).
- Learning-domain state (lesson progress, vocabulary mastery, review schedule).
- Account state (profile, settings, subscription status).
- Persistence adapters (local storage/database/remote synchronization).

Do not store all application state in one global store. Define ownership and persistence requirements per domain. Offline-first behavior and conflict resolution will be designed in the relevant implementation phase.

## 9. Routing and composition

The route registry is metadata, not proof that every screen exists. Each implemented route must resolve to a real screen, with explicit loading, error, empty, and not-found states. Modal routes must have modal semantics and must not be represented as ordinary tab destinations.

The application shell should compose providers and global layout only. It must not contain the business logic or markup for every feature.

## 10. Performance and resilience principles

- Prefer route-level and feature-level lazy loading.
- Avoid eager importing all production content and media.
- Load a lesson and its assets when needed.
- Validate content at ingestion boundaries and isolate a malformed file from unrelated content.
- Use bounded concurrency for remote content fetches.
- Cache immutable content with explicit versioning and invalidation.
- Keep expensive parsing and transformations out of render paths.
- Provide accessible loading, empty, error, and offline states.

## 11. Naming and code conventions

- Use descriptive, domain-oriented names.
- Prefer named exports for reusable utilities and types; use default exports for route-level React components only when it improves consistency.
- Keep files cohesive; split by responsibility, not by arbitrary line count.
- Avoid generic folders such as `misc`, `helpers`, or `common` for domain-specific logic.
- Use strict TypeScript types at boundaries. Avoid `any` and unchecked casts for content from JSON.
- Keep Arabic strings and translations in content or localization resources rather than scattering them through unrelated logic.

## 12. Quality gates

Before a phase is considered complete, run the applicable checks and report the actual result:

- `npm run typecheck`
- `npm run lint`
- `npm run build`
- `npm run verify-content`
- Relevant unit/integration tests
- Manual browser checks for changed user flows

Do not report a check as passed unless it was run successfully. Device-specific Android/iOS checks must be reported separately from browser checks.

## 13. Migration discipline

- Work on a dedicated branch; do not develop directly on `main`.
- Keep each commit focused and reversible.
- Do not move or rename existing modules without updating all imports and validating the build in the same change.
- Preserve `public/Lingivo-v51.html` unchanged as the approved comparison artifact.
- Do not import the HTML reference at runtime.
- Update this document when an architectural decision changes, and record consequential decisions in `docs/architecture/decisions/`.
