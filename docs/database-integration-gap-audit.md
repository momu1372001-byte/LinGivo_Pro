# Lingivo database integration gap audit

**Audit date:** 2027-01-01  
**Scope:** Read-only review of the connected Supabase project and the current GitHub implementation.  
**Production safety:** No SQL writes, schema changes, migrations, data writes, branch merges, or Edge Function deployments were performed during this audit.

## Executive result

The Supabase project is reachable and healthy, but the Lingivo application schema is not deployed to it yet.

- Supabase project: `lsrmaunljwwgjsnawjjw`
- Project status: `ACTIVE_HEALTHY`
- PostgreSQL: 17.12
- The `public` schema currently contains **zero application tables**.
- Supabase migration history returned **zero project migrations**.
- Deployed Edge Functions returned **zero functions**.
- Supabase development branches returned **zero branches**.
- Supabase security, performance, and health issue checks completed and returned no findings. This is not evidence that Lingivo's future schema is secure; the application tables are not present yet.

Supabase's built-in schemas (such as `auth`, `storage`, and `vault`) are platform-managed infrastructure and must not be counted as Lingivo application tables.

## Existing repository assets

The repository already contains two SQL migration files:

1. `supabase/migrations/202612280001_initial_user_data.sql`
   - `profiles`
   - `lesson_progress`
   - `user_preferences`
   - `vocabulary_favorites`
   - `set_updated_at` trigger function and update triggers
   - Auth user provisioning trigger
   - RLS policies and authenticated grants

2. `supabase/migrations/202612280002_ai_usage_limits.sql`
   - `ai_usage_events`
   - Daily request quota function `consume_ai_request`
   - Service-role-only execution intent

The presence of these files in GitHub is not proof they have been applied to Supabase. The live migration list was empty.

The repository also contains `supabase/functions/lingivo-tutor/index.ts` and AI client/test code. The function is present in source but no Edge Function is deployed in the connected project.

## Current application integration

### Existing wiring

- `src/app/configuration/appConfig.ts` reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; the client is considered configured only when both exist.
- `src/services/supabase/client.ts` creates a browser Supabase client from those public variables.
- `src/features/auth/AuthProvider.tsx` implements session restore, auth state subscription, password sign-in/sign-up/sign-out and recovery.
- `src/services/supabase/learningData.ts` reads and upserts `lesson_progress`.
- `src/app/AppShell.tsx` calls the lesson progress sync for authenticated users.
- `.env.example` has empty Supabase variables. This does not tell us whether Vercel has production environment variables configured; that needs a separate deployment configuration check.

### Confirmed gaps and risks

1. **No deployed application schema:** the existing auth and progress flows will fail against this project's current empty `public` schema if they attempt to query `lesson_progress`.
2. **No deployed migrations:** the migration files need review and an explicit, reproducible deployment process.
3. **Progress merge is lossy:** `syncLessonProgress` resolves local/remote records by comparing timestamps and upserts the merged result. It does not preserve attempt history or protect against all concurrent updates.
4. **Other learner state is local-only:** XP, coins, streak, learned/read/dialogue state, profile, goals, inventory, avatar/theme, settings and activity data are read/written through localStorage in several features. They do not yet have a complete cloud repository contract.
5. **Favorites are local-only:** the app has local favorite handling; the database table exists only in an unapplied migration.
6. **SRS/review is not cloud-integrated:** local review data exists, but no complete cloud schema/repository contract is in place.
7. **Economy is client-controlled:** rewards, XP, coins, inventory and purchases must not be trusted as client-authored balances. They need server-authoritative, idempotent ledger/operation design before cloud writes are enabled.
8. **Guest-to-account merge is not implemented:** guest data must remain isolated and be migrated only through a validated, explicit merge policy.
9. **AI is not deploy-ready in the connected project:** source code exists, but no Edge Function is deployed. Required secrets must be configured server-side and never exposed to the browser.
10. **Payments and premium:** the app config currently has real payments disabled. No payment-provider integration should be inferred.
11. **Storage and notifications:** no complete application bucket/policy or notification backend has been verified.
12. **Environment configuration remains unverified:** confirm the Vercel project uses the correct project URL and publishable/anon key, without reading or exposing secret values.

## Recommended target architecture

Use domain repositories over a shared typed persistence and sync layer. Keep local guest storage separate from authenticated account storage. Cloud persistence is enabled only for authenticated users and only after the relevant table, RLS policies, and integration tests exist.

### Domain areas to model

| Domain | Proposed persistence responsibility | Priority |
|---|---|---|
| Identity/profile | profile display fields and account lifecycle | P0 |
| Preferences | language, direction, appearance, learning goals and feature settings | P0 |
| Lesson progress | current per-lesson summary plus append-only attempt history | P0 |
| Vocabulary | learner-word state, favorites, mastery and review scheduling | P1 |
| SRS | review state, due dates, algorithm version and review events | P1 |
| Activity | append-only learner activity events and derived summaries | P1 |
| Economy | XP/coin ledger, balance projection, inventory and idempotent reward claims | P1 |
| Achievements | achievement definitions/version and learner unlock events | P2 |
| AI usage | quota events and server-side rate-limit enforcement | P1 |
| Files | private user-owned storage metadata and bucket policies | P2 |
| Notifications | preferences, delivery records and opt-in state | P2 |
| Premium | entitlement state from a verified payment webhook/provider | P2 |

This is a domain inventory, not a final physical schema. Table boundaries and fields must be finalized against all current product flows and source content before migrations are authored.

## Migration and security requirements

- Keep all new schema work in versioned migration files in GitHub.
- Do not apply migrations to the connected production project during this design/audit stage.
- Every table in an exposed schema must enable RLS.
- Revoke default client grants and grant only required operations.
- Use explicit per-operation policies with ownership predicates; UPDATE policies need both `USING` and `WITH CHECK`.
- Never expose `service_role` or other secret keys in Vite/browser variables.
- Server-authoritative economy and AI operations must run behind authenticated server-side functions with input validation, rate limits and idempotency.
- Add automated RLS tests for allowed and denied access, including cross-user access attempts.
- Add schema and migration verification to CI.
- Generate TypeScript database types from the reviewed schema and use them in repositories.

## Next implementation sequence

1. Finish source inventory for every localStorage key and every feature that mutates learner state.
2. Define domain contracts, ownership, retention, merge semantics and source-of-truth for each domain.
3. Review and revise the two existing migrations; do not apply them as-is without this review.
4. Design the first development schema for identity, preferences, lesson progress/attempts, vocabulary/SRS and activity.
5. Add RLS and pgTAP tests, then validate in a disposable/local or isolated development database.
6. Implement typed Supabase repositories and replace direct feature-level Supabase/localStorage access incrementally.
7. Add durable offline mutation queue, idempotency and conflict resolution.
8. Design server-authoritative economy and AI endpoints.
9. Run application tests and Supabase security/performance advisors.
10. Only after review and explicit approval, prepare a production rollout and migration backup/rollback plan.

## Safety record

This document records observations only. It does not authorize or perform production changes. The live project's `public` schema and data were not modified.


## 2027-01-01 follow-up: current repository call-site verification

A second read-only pass inspected the current `main` versions of the runtime entry points and the principal learner feature files. This pass confirms the following concrete call sites:

| File | Verified persistence / Supabase responsibility | Current limitation |
|---|---|---|
| `src/app/configuration/appConfig.ts` | Reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. | Configuration is conditional; repository inspection cannot prove that Vercel production environment variables are correctly populated. |
| `src/services/supabase/client.ts` | Creates the browser Supabase client. | A client instance is not evidence that learner domains are cloud-synced. |
| `src/features/auth/AuthProvider.tsx` | Restores the Supabase session and subscribes to auth state; exposes sign-in, sign-up, sign-out and recovery flows. | Auth identity/session is present, but it does not provision or synchronize all learner-domain records by itself. |
| `src/services/supabase/learningData.ts` | Selects, upserts and deletes rows in `public.lesson_progress`. | The target table is absent from the currently connected production project, so this path cannot complete successfully against that project until a reviewed migration is deployed. |
| `src/app/AppShell.tsx` | Loads/saves local lesson progress and invokes cloud progress synchronization for authenticated users. | Progress is a summary keyed by lesson; attempt-level history, robust concurrency and domain-specific conflict resolution are not implemented here. |
| `src/features/profile/ProfilePage.tsx` | Reads/writes `he1`, `he_plus`, `lingivo.user-profile.v1`, `lingivo.user-settings.v1`, `hx_lang`, and lesson-progress keys; handles reset, export/import and selected-key deletion. | Backup currently serializes the `he1` payload rather than a complete versioned export of every learner domain; cleanup is not yet a centralized data-domain registry. |
| `src/app/V51Chrome.tsx` and `src/features/learning/V51LearnHome.tsx` | Read and write the legacy `he1` learner snapshot. | These main-branch files still show unscoped legacy state access. PR #24 proposes the account/guest namespace boundary, but it remains unmerged and must be validated as a complete application-wide change. |
| `src/features/ai/AiTutorPage.tsx` | Gates the tutor UI on Supabase configuration and calls the AI service layer. | React conversation messages are not shown as persisted history in this page; do not infer that v51's separate AI REST tables exist in this project. |

### Confirmed implementation boundary

- The current main branch has a real Supabase Auth client integration and a lesson-progress data-access module.
- The current main branch does not have a deployed Lingivo application schema in the connected production project.
- Local learner state is still spread across legacy and feature-specific browser-storage keys. PR #24/#25 are foundations for isolation and repository contracts, not proof of completed cloud sync.
- No source-level finding in this pass authorizes production DDL or data migration.

### Next source-inventory work still required

The source pass above is a targeted call-site verification, not yet a complete static trace of every read/write across every feature and every dynamic field. Before finalizing the ERD, continue with:

1. Enumerate every `localStorage` / `sessionStorage` access in the full current feature tree and classify the key, owner, writer, reader and lifecycle.
2. Trace all `he1` and `he_plus` property mutations, including rewards, stories, dialogues, immersion, achievements, daily tasks and shop actions.
3. Compare those findings with the complete v51 state-field inventory and any newer HTML reference explicitly designated by the product owner.
4. Define canonical domain contracts and acceptance rules before physical tables are finalized.

**Safety:** This follow-up is documentation only. No production Supabase data, schema, migration history, Edge Function or deployment setting was changed.


## 2027-01-01: learner persistence source inventory (read-only)

### Scope and method

- Enumerated the complete current `main` TypeScript/TSX source tree under `src/`: 44 files; the Git tree response was not truncated.
- Read the files and extracted all direct `localStorage`, `sessionStorage`, Supabase client and `.from(...)` call sites. Then inspected the relevant write/read sections rather than inferring semantics from key names alone.
- Re-read the authoritative `public/Lingivo-v51.html` from `main`. Its Git blob SHA is `ba988599b094d9c22c65daeed22fd15316a1e312`, matching the previously verified v51 baseline.
- This is a source-code inventory, not a runtime/browser test. Dynamically generated keys, data stored by external SDKs, browser caches, and code outside the inspected source trees may require separate tracing.

### A. Current React application's storage inventory

| Storage key | Read/write locations observed | Data meaning evidenced by code | Preliminary target / handling |
|---|---|---|---|
| `he1` | `V51Chrome.tsx`, `V51LearnHome.tsx`, `AppShell.tsx`, `FeatureWorkspace.tsx`, `ProfilePage.tsx` | Legacy learner snapshot. Confirmed fields include identity/display name, XP, coins, streak, last activity date, seconds, path position, learned words, read stories, dialogue completion, stars, goal, avatar/theme/owned themes, daily XP/date, inventory, speech/mute settings, appearance and premium-until timestamp. Workspace additionally reads/writes `fav`, `favD`, `lp`, `dm`, `imd`, `cs`, `cc`, `chp`, `sl`, `sw`, `cn`, `lr`, and `p`. | Must be decomposed into domain-owned records. Do not map the entire JSON blob to one opaque row as the final model. Preserve a versioned import path and legacy compatibility until verified migration. |
| `he_plus` | `ProfilePage.tsx` reads `log`; reset clears `log`. | React code currently consumes only daily activity log entries with optional XP/cards values. | Activity summary/history domain after verifying exact shape and retention. Do not assume other v51 subfields are active in React. |
| `lingivo.lesson-progress.v1` | `AppShell.tsx`; `ProfilePage.tsx` reset/delete | Per lesson: percentage and completedAt. Account-specific key suffix is also constructed as `.user.<userId>`. | Candidate lesson progress summary with owner + content lesson FK; add attempt/event history separately rather than overloading this summary. |
| `lingivo.vocabulary-favorites.v1` | `FeatureWorkspace.tsx` | Array of vocabulary content IDs. | User-vocabulary relation with unique user/content key; content IDs must be validated against registry/version. |
| `lingivo.vocabulary-review.v1` | `FeatureWorkspace.tsx` | Per vocabulary ID: repetitions, intervalDays, nextReviewAt. | SRS state per user and vocabulary item; record algorithm/version and timestamps. Review events/history remain a separate design decision. |
| `lingivo.user-profile.v1` | `FeatureWorkspace.tsx`, `ProfilePage.tsx` | Display name and daily goal (the workspace stores goal as a string). | Canonical profile fields; define normalization and conflict policy with Supabase Auth metadata and `he1`. |
| `lingivo.user-settings.v1` | `FeatureWorkspace.tsx` | Font scale, playback rate, volume, show translations, reduce motion. | User preferences with typed columns or validated JSON document; define device-only vs account-synced preferences. |
| `hx_lang` | `V51Intro.tsx`, `ProfilePage.tsx`, `i18n/runtime.ts` | UI locale selection (ar/en/fr/es/tr). | Account preference only if product rules require cross-device language sync; otherwise retain as device preference. |
| `hx_intro_d` | `V51Intro.tsx` | In-progress onboarding answers/step state. | Treat as transient onboarding draft; decide whether resumable across devices. Do not conflate with durable learner profile. |
| `hx_imute`, `hx_lang_ok`, `hx_intro` | `V51Intro.tsx` / i18n | Intro sound and onboarding/locale completion flags. | Mostly device/UI state; classify individually before any cloud persistence. |

**Important current-main finding:** the main-branch screens `V51Chrome.tsx` and `V51LearnHome.tsx` still directly access the global `he1` key. PR #24 proposes learner-scoped storage isolation, but it is open and unmerged. Therefore this inventory does not certify that all main-branch learner writes are currently account-isolated.

### B. Legacy v51 storage inventory (reference only; not all are implemented in React)

The HTML reference contains a wider persistence surface than the current React implementation. The following keys/patterns were found by static inspection:

| Key / pattern | Evidence and likely responsibility | Migration safety note |
|---|---|---|
| `he1` | Primary v51 learner state: XP/economy, path and lesson mastery, learned/read/dialogue progress, inventory, themes/avatar, streak/daily activity and premium trial metadata. | Must be split into independently validated domains; no blind JSON overwrite. |
| `he_plus` | Extended state: observed subfields include `cw`, `srs`, `log`, `fs`, `rate`, `voice`, `th`, `rt`, `wg`, `best`, `claimed`, `ach`. | Verify each subfield's exact semantics, units, lifecycle and overlap with React keys before schema design. |
| `hx_a` | Legacy local account/auth registry is referenced by the boot/account isolation code. | Never migrate local password material, salts, password hashes, recovery hashes or authentication secrets. Supabase Auth is the identity authority. |
| `hx_d_<accountId>`, `hx_d_guest` | Per-local-account and guest data snapshots. | Requires explicit deterministic guest/account merge policy and idempotent import; never assume accountId is a Supabase UUID. |
| `hx_own`, `hx_s` | Current local owner/session selection context. | Treat as legacy routing/session metadata, not as proof of authenticated ownership. |
| `hxai_s_<owner>` | Per-owner AI tutor session/history cache in local storage. | Determine whether it contains conversation content or only ephemeral state; apply privacy/retention rules before deciding cloud persistence. |
| `hx_dq` | Daily quest baseline/progress snapshot. | Model daily task claims and rewards as idempotent server-validated events if rewards affect balances. |
| `hx_trial_used` | Local premium trial-used marker. | Not authoritative for subscription or entitlement. Replace with trusted server/provider entitlement state; do not trust client flags for premium access. |
| `hx_intro_data`, `hx_intro_d`, `hx_intro`, `hx_lang`, `hx_lang_ok`, `hx_imute` | Onboarding answers, completion and UI locale/audio preferences. | Split transient onboarding from durable profile preferences. |
| `fxq` | Session-storage boot/reload transition flag. | Ephemeral browser/session state; not a database record. |
| `__t`, `x` | Storage availability / locale probing keys. | Technical probes only; do not migrate. |

The HTML includes dynamic owner-scoped keys and helper-based storage access; static string extraction alone is insufficient to establish every read/write path. The list above is a minimum inventory of observed keys, not a final data contract.

### C. Confirmed Supabase integration boundary

1. `src/services/supabase/client.ts` creates a Supabase client only when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured.
2. `src/features/auth/AuthProvider.tsx` restores and observes Supabase Auth sessions and exposes authentication operations.
3. `src/services/supabase/learningData.ts` is the only direct table data-access module found in the inspected `src/` tree. It selects/upserts/deletes `public.lesson_progress`.
4. `src/app/AppShell.tsx` invokes that module for authenticated learner progress. It merges by comparing `completedAt` timestamps, then upserts the merged summary.
5. No other direct `.from(...)` table access was found in the inspected 44 TS/TSX files. This does not rule out Edge Function calls, REST calls, or dynamically loaded external integrations outside those matches.
6. The connected production project was separately observed to have zero `public` application tables and zero applied migrations at the time of the read-only audit. Consequently, the current lesson-progress integration has no deployed target table in that project at that observation time.

### D. Data-domain decomposition to use for the next design pass

| Domain | Required durable records (candidate) | Critical invariants to specify before SQL |
|---|---|---|
| Identity & profile | Auth-linked profile; public display name; account lifecycle | Auth user is owner authority; no duplicate credentials; deletion/export semantics. |
| Preferences | Locale, daily goal, accessibility, audio/UI preferences | Separate account-synced preferences from device-only settings; typed validation and defaults. |
| Learning progress | Lesson progress summary, node mastery, attempts, answers, scores, completion events | Stable content IDs/version; immutable attempt history; monotonic or explicitly resettable mastery; idempotent completion. |
| Vocabulary & SRS | Favorites, learned vocabulary, per-user review state, review events | Stable word IDs; SRS algorithm/version; timezone and due-date semantics; merge rules. |
| Economy | XP ledger, coin ledger, reward claims, inventory, purchases/unlocks | Server-authoritative balances; append-only/idempotent events; no client-supplied balance writes; transaction boundaries. |
| Engagement | Daily activity, streaks, daily goals, quests, achievements | Timezone/day-boundary policy; duplicate claim prevention; replay protection. |
| Stories & dialogue | Read/favorite markers, dialogue completion, roleplay progress/messages if retained | Content version; privacy and retention for free text/audio; separate completion from transient session. |
| AI | Usage events/quotas; optional conversation metadata/messages | Server-side quota enforcement; no service-role key in client; explicit retention/consent and abuse controls. |
| Entitlements | Trial history, subscription/provider entitlement state | Provider/server authority; client flags never grant premium access. |
| Operations & compliance | Export jobs, deletion requests, audit events where justified | Least privilege, retention limits, data minimization and verified deletion cascade. |

### E. Explicit unresolved questions (must not be guessed)

- Which exact v51 and React fields are account-wide versus device-only?
- What timezone determines streaks, daily XP, daily quest reset and SRS due dates?
- Are roleplay messages, microphone transcripts and AI tutor conversations persisted, and for how long?
- Which achievements are derived views versus immutable earned claims?
- Are shop purchases purely virtual and which items are consumable, unlocks or cosmetics?
- How should guest data merge with an existing account when both have progress, SRS state, balances or conflicting preferences?
- What is the stable content identity/versioning strategy for lessons, nodes, dialogues, stories and vocabulary across future content releases?
- Which data must be retained, exported or deleted when a user deletes an account?

### F. Next engineering action

Use this inventory to produce the canonical domain model and ERD, then map every legacy field/key to exactly one destination or explicitly mark it as device-only, transient, derived, obsolete or prohibited from migration. Do not write production migrations until that mapping, merge policy, RLS matrix, indexes, and test fixtures are reviewed.

**Safety statement:** This inventory and documentation update do not modify Supabase schema/data, deploy functions, change secrets, or alter production configuration.
