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
