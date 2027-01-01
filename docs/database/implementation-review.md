# Lingivo database implementation review

Date: 2027-01-01
Working branch: `database/implementation-free-plan`
Stacked draft review: [PR #27](https://github.com/momu1372001-byte/LinGivo_Pro/pull/27)

## Production safety baseline

The hosted Supabase project is intentionally unchanged. The last read-only inspection returned:
- Project status: `ACTIVE_HEALTHY`.
- Public application tables: none.
- Applied migrations: none.
- Deployed Edge Functions: none.
- Supabase security/performance/health checks: complete with no findings returned.

Do not apply any migration or deploy any Edge Function to the hosted project without a separate explicit production rollout approval.

## Preserved schema and additive work

- The two original migrations remain unchanged.
- The first migration creates `profiles`, `lesson_progress`, `user_preferences`, and `vocabulary_favorites`, with owner RLS policies.
- The second migration creates `ai_usage_events` and a service-role-only `consume_ai_request` RPC.
- The additive learner-domain migration `20270101123918_lingivo_learner_domains_v1.sql` creates 19 additional tables and adds timezone/locale fields to `user_preferences`.
- The learner-domain schema includes lesson attempts/node progress, vocabulary state/review events, activity days, XP/coin ledgers, inventory, claims/unlocks, story/dialogue progress, achievements, daily tasks, entitlements, import batches/items, and idempotent operation receipts.

## Verified local CI evidence

GitHub Actions run [#53141212407](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/53141212407) completed successfully at the time of the recorded run:
- Supabase CLI installed and version/command checks completed.
- Isolated local Supabase started.
- All three then-committed migrations were applied on a clean local reset.
- Four pgTAP files passed: 60 tests total.
- Local Supabase was stopped after the test.

This result applies to the exact test/migration state at that run. It does not certify later edits automatically.

## Additional work after that run

- Expanded `003_learner_domains_security_test.sql` to exercise two-user visibility across all 19 learner-domain tables and assert schema/grant boundaries.
- `004_learner_domain_owner_isolation_test.sql` contains direct two-user row-isolation and negative cross-owner write tests.
- Added manual CI dispatch and serialized runs to `database-ci.yml`.
- Added typed profile/preferences and vocabulary-favorites services with local fallback/retry handling.
- Added a typed client contract for the v51 vocabulary review RPC.
- Added a CLI-driven follow-up workflow that generates the next migration using `supabase migration new`, applies a timezone-aware AI quota function, and adds a transaction-safe, idempotent SRS RPC based on the exact v51 1/10-minute learning steps and review intervals. Direct authenticated writes to review events/state are revoked; the RPC derives the owner from `auth.uid()`.
- Corrected the existing learner-repository test fixture so negative XP is rejected by its codec, and refactored its constructor to run under Node's strip-only TypeScript execution mode.

**Important:** The follow-up migration is generated inside CI and is not yet committed. The most recent workflow attempt was cancelled while rapid commits were updating the branch; the latest SQL and test changes still require one uninterrupted successful run. Do not treat timezone or SRS behavior as verified until that run completes and logs are reviewed.

## Confirmed application integration gap

The current React application still has remote persistence primarily for lesson progress:
- `src/services/supabase/learningData.ts` reads and upserts `lesson_progress`.
- Profile fields, UI preferences, vocabulary favorites, vocabulary review state, story/dialogue state, activity, and economy state are still primarily written to local storage in the inspected components.
- Local storage namespaces and guest/account separation exist, but a complete server synchronization pipeline for these domains is not yet implemented.

Economy data (XP, coins, inventory, achievements, rewards) must not be trusted from a client-supplied snapshot. It needs validated, idempotent server-side operations and a provenance policy before it becomes authoritative in the database.

## Remaining database closure gates

1. Run the latest expanded pgTAP suite from a clean local Supabase reset and inspect logs; fix any failures.
2. Generate and verify the timezone-aware AI quota migration; test DST-aware local-midnight boundaries and invalid/missing timezone fallback.
3. Add narrow transactional RPCs for reward/economy issuance, SRS review application, activity aggregation, and guest-data import, each with idempotency and authenticated ownership checks.
4. Integrate the typed v51 review RPC with a user-facing review session once the current React feature surface is identified; add app-level tests for profile/preferences, favorites, and review sync while preserving guest/local fallback.
5. Implement resumable guest-to-account import with a validated schema version, stable fingerprint, conflict rules, and duplicate protection.
6. Verify the Edge Function against the new quota behavior and add tests for authentication, request validation, provider errors, and quota exhaustion.
7. Generate database TypeScript types and run typecheck, lint, production build, content regression, and database tests.
8. Review Supabase security/performance/health findings after any approved schema rollout.
9. Only after local gates pass, prepare a separate production migration plan with backup/rollback steps and request explicit rollout approval.

## Current review status

This branch is a draft, stacked review against `docs/database-integration-gap-audit`. It is not merged to `main`. No hosted database changes or Edge Function deployments have been made.
