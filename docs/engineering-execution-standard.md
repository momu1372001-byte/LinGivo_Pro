# Engineering execution standard

**Status:** Active engineering standard for subsequent Lingivo work.
**Applies to:** All frontend, content, persistence, backend, mobile, security, and deployment changes.
**Baseline:** Repository `main` at the time this branch was created. Product HTML references are evolving; the latest explicitly designated owner-provided reference takes precedence.

## 1. Non-negotiable engineering qualities

Every change must be:

- **Modular:** one clear responsibility per module; stable public interfaces; no circular dependencies.
- **Extensible:** new content types, exercise types, locales, providers, and platforms should be added through contracts/adapters rather than rewriting unrelated features.
- **Typed and validated:** validate data at external boundaries; avoid unchecked JSON casts and implicit assumptions.
- **Resilient:** define loading, empty, offline, retry, timeout, and failure behavior. Never display a success state for an operation that did not succeed.
- **Secure by default:** enforce ownership server-side; use RLS for user data; keep privileged secrets server-side; validate all server inputs.
- **Observable and testable:** deterministic domain logic, focused automated tests, meaningful errors, and actionable diagnostics.
- **Backward-compatible where practical:** version persisted formats and content schemas; provide explicit migrations and rollback paths.
- **Accessible and internationalized:** RTL/LTR, keyboard, screen-reader, responsive layouts, and locale-aware formatting are first-class.
- **Performance-conscious:** avoid loading all content/media eagerly; use bounded concurrency, caching, and lazy feature loading where justified.
- **Maintainable:** cohesive files, domain names, documented decisions, no speculative abstractions or needless folder scaffolding.

A feature is not complete because its screen exists. Its end-to-end workflow, persistence, error states, accessibility, tests, and relevant platform behavior must work.

## 2. Architecture boundaries

Keep the application a modular monolith unless measured constraints justify a change.

- `app`: composition, providers, routing, configuration.
- `features`: user workflows and feature-owned UI.
- `components`: reusable presentation; no feature-internal dependencies.
- `content`: versioned educational assets, schemas, validation, manifest and registry.
- `services`: external/platform adapters behind typed contracts.
- `state`: domain state and persistence orchestration, not transient UI state.
- `core`: framework-independent primitives; no imports from app/features/UI.

Dependency direction must point inward toward stable contracts. Do not import React pages into services or UI into content/domain modules. Cross-feature collaboration uses public APIs or app-level orchestration.

## 3. Data ownership and lifecycle

Classify every data item before implementing persistence:

1. **Public immutable content:** versioned JSON/assets, not per-user SQL rows by default.
2. **Ephemeral UI state:** in-memory only unless a documented user experience requires restoration.
3. **Guest learner state:** local, namespaced, exportable, and usable offline.
4. **Authenticated learner state:** local cache plus owner-scoped cloud data with explicit synchronization.
5. **Server-authoritative state:** economy balances, purchases, entitlements, AI quota, and other abuse-sensitive values; never trust client-calculated writes.
6. **Derived state:** computed from source records; do not persist redundant copies without a clear performance/consistency reason.

Supabase Auth is the sole credential/session authority. Never migrate legacy password hashes, salts, recovery codes, service-role keys, or provider secrets into application tables or browser storage.

## 4. Local-first and synchronization contract

The local experience must remain usable when the network or Supabase is unavailable.

- Use a stable learner namespace: guest identity is distinct from each authenticated account.
- A local record must carry a stable domain ID, schema version, update metadata, and enough information to resolve retries.
- Cloud writes must be idempotent where retries are possible.
- Do not use wall-clock timestamps alone as a universal conflict-resolution strategy. Define merge semantics per domain (monotonic counters, append-only events, set membership, versioned documents, or explicit user choice).
- Sync must never upload one account's data into another account's namespace.
- Guest-to-account migration must be an explicit, resumable, idempotent operation with a preview/merge policy; do not silently overwrite either side.
- Sign-out must not erase guest data or expose the prior account's local data to the next account.
- Treat partial sync as a first-class state and retain retryable local changes until acknowledged.
- Record sync status and errors without leaking personal data or credentials into logs.

## 5. Product reference and change control

HTML references evolve. For each new supplied reference:

1. Record exact filename/version and a content hash.
2. Compare screens, interactions, content, animations, and state transitions with the previous reference and current app.
3. Classify changes as added, changed, removed, or unresolved.
4. Preserve intentional differences only when the owner confirms them.
5. Update the traceability matrix and tests before marking parity complete.

Do not hard-code v51 as a permanent ceiling or assume a later file is authoritative unless the owner designates it as current.

## 6. Delivery workflow

- Branch from current `main`; never develop directly on `main`.
- Keep PRs focused and small enough to review. Avoid stacking long-lived PRs on stale branches.
- Every PR states scope, non-goals, data/security impact, migration impact, test commands/results, manual checks, and known limitations.
- Do not merge merely because CI is green; inspect behavior and acceptance evidence.
- Do not apply production database migrations, change live project settings, or perform destructive data operations without explicit approval.
- Keep migrations additive and reversible when feasible; document backfill, rollout, compatibility window, and rollback.
- Pin/lock dependencies and avoid adding packages when platform/library capabilities already exist.

## 7. Quality gates

Run and report actual outcomes, not intended outcomes:

- TypeScript: `npm run typecheck`
- Lint: `npm run lint`
- Production build: `npm run build`
- Content integrity: `npm run verify-content`
- Relevant domain checks: lesson engine, audio, auth, AI, platform hardening, regression scripts
- Automated tests for changed behavior, including failure and boundary cases
- Manual browser/device checks for affected workflows and RTL/LTR layouts

A failed or unrun check must be listed as such. Browser CI does not prove physical Android/iOS behavior or live Supabase integration.

## 8. Current foundation risks to resolve before expanding cloud persistence

The existing `syncLessonProgress` implementation merges by `completedAt` and upserts a whole snapshot. That is a narrow lesson-summary policy, not a general sync engine. Before broadening it:

- Define lesson-progress semantics: best score vs latest score, completion monotonicity, attempts, reset behavior, and content-version compatibility.
- Introduce domain-specific repositories and typed contracts; UI components must not write directly to storage or Supabase.
- Define guest/account isolation and merge behavior, including interrupted migrations.
- Validate profile provisioning, preference versioning, account switching, sign-out, deletion, and local cleanup.
- Add deterministic tests for retries, duplicate events, stale writes, offline recovery, partial failures, and two-account shared-device isolation.
- Verify the target Supabase project and applied migration state separately; repository SQL files do not prove production deployment.

No new SQL migration should be created until domain semantics, ownership, RLS policy, indexes, data retention, and rollback are reviewed.

## 9. Execution sequence

1. **Baseline integrity:** resolve stale/stacked PR state; verify what is actually in main; record current CI and source inventory.
2. **Identity boundary:** formalize guest/account namespaces and session-driven account transitions.
3. **Persistence boundary:** typed repositories, local adapter, cloud adapter, sync status and retry contract.
4. **Learning data:** progress and attempt semantics, favorites, SRS versioning and migration.
5. **Trusted systems:** server-authoritative economy, rewards, entitlements, and AI quota/history.
6. **Remaining product domains:** achievements, challenges, stories/dialogues, notifications, backup/restore.
7. **Database evolution:** ERD, migrations, RLS, RPCs, Edge Functions and live integration validation after product rules are settled.

Each stage must ship with tests and documentation. Do not start later stages by creating speculative tables.

## 10. Definition of done

A change is done only when:

- Requirements map to observable user behavior and source/reference evidence.
- Domain contracts and ownership are explicit.
- Happy path, empty state, offline path, and failure/retry path are handled.
- Security and account isolation are verified where applicable.
- Automated checks pass and manual checks are recorded.
- Accessibility and RTL/LTR are checked for UI changes.
- No unrelated regressions or unreviewed migration side effects remain.
- Documentation describes what is implemented, not just the intended target.
