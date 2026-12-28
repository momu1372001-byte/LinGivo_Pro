# ADR-001: Use a modular monolith for the Lingivo frontend

- **Status:** Accepted as the migration baseline
- **Date:** 2026-12-28
- **Decision owners:** Lingivo project

## Context

Lingivo is a single learning product with tightly connected learning flows, progress, content, profile, audio, and account capabilities. The current repository is a React + TypeScript + Vite frontend with an initial content registry and Supabase client. Splitting the product into independently deployed frontend services would add operational complexity before the feature boundaries and domain contracts are stable.

## Decision

Keep one deployable frontend and organize it as a modular monolith:

- `app` composes providers, routes, and the application shell.
- `features` own user-facing capabilities and workflows.
- `components` contain reusable presentation primitives.
- `core` contains framework-independent shared contracts and utilities.
- `content` owns content schemas, validation, loading, and registry resolution.
- `services` encapsulate external providers and platform capabilities.
- `state` owns domain state and persistence coordination.
- `styles` and `assets` own shared presentation resources.

The modules must communicate through explicit contracts and public APIs. Cross-feature imports into internal implementation files and circular dependencies are discouraged.

## Consequences

### Positive

- One build and deployment pipeline.
- Clear ownership boundaries for future developers.
- Easier incremental migration from the HTML reference.
- Feature-level testing without introducing distributed-system complexity.
- Ability to replace service providers behind stable interfaces.

### Trade-offs

- Module boundaries must be enforced by review and, later, automated tooling.
- A modular monolith can become coupled if features import each other's internals.
- Native mobile capabilities may require platform adapters or a separate native shell later; this ADR does not decide the mobile packaging technology.

## Non-goals

- This decision does not claim that the feature modules already exist.
- This decision does not select Capacitor, React Native, or another mobile runtime.
- This decision does not approve a rewrite of the existing content schemas.
- This decision does not authorize changing the approved v51 design or behavior.
