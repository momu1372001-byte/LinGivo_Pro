# Section 4 — data protection and service continuity

**Status:** repository safeguards and local verification added; hosted backup/restore evidence remains an external operational gate.  
**Branch:** `database/implementation-free-plan`  
**Safety boundary:** no hosted project settings, production data, schema, or functions are changed by this section.

## Protection controls in the repository

- Supabase Auth is the identity authority. User-owned rows reference `auth.users` and are protected by RLS/owner-scoped policies.
- Sensitive economy, reward, entitlement, lesson-attempt, and review writes are restricted to trusted server functions/RPCs rather than browser-authored balances or scores.
- Edge Functions validate the bearer token with Supabase Auth, bind privileged operations to the verified user ID, validate request shape and size, restrict browser origins, and return `Cache-Control: no-store` where implemented.
- Service-role credentials are read only from server environment variables. They must never be committed or exposed to browser bundles.
- Account deletion is performed through the authenticated `delete-account` Edge Function using the verified session user ID. The database foreign-key cascade is the source of deletion cleanup, not client-side table-by-table deletion.
- Guest import and offline queues do not promote client-provided economy balances, rewards, inventory, or premium entitlements to trusted server state.

## Added regression coverage

- `supabase/tests/024_account_lifecycle_security_test.sql` verifies that deleting an Auth user cascades deletion through the profile, lesson progress, preferences, vocabulary favorites, lesson-node progress, vocabulary learning state, story progress, dialogue progress, and activity history.
- Existing security suites continue to cover RLS enablement, owner isolation, restricted writes, and server-only reward/economy operations.
- The database CI recreates a clean local Supabase database from committed migrations, regenerates and compares TypeScript database types, runs pgTAP, and executes authenticated Edge Function integration tests.

## Backup, restore, and continuity procedure

1. Before any hosted migration or function rollout, confirm a current recoverable backup exists in the Supabase dashboard for the target project and record its timestamp, retention window, and restore method.
2. For the Free project, do not assume point-in-time recovery, automated backup retention, or a downloadable backup is available. Confirm the actual plan capabilities in the project dashboard before relying on them.
3. For a logical export where supported, export schema and data using the Supabase-supported database tooling from a controlled environment. Store the encrypted artifact outside Git, restrict access, and record a checksum and creation time. Never place production dumps in this repository or a public CI artifact.
4. Restore only into an isolated non-production project or local environment first. Verify migration state, row counts, key relationships, RLS, critical RPCs, and an authenticated sign-in/read/write/delete smoke test before considering recovery complete.
5. Keep a written rollback decision: stop rollout, restore the verified backup when necessary, and redeploy the previously validated Edge Function versions. Do not attempt an unreviewed destructive reverse migration.
6. After recovery, rotate any credential suspected of exposure and verify Auth, database, and Edge Function health.

## Release gates and current limits

- Local migration, pgTAP, and Edge Function CI are required gates; a green CI run is not proof of a hosted backup or a successful restore drill.
- A hosted staging deployment and restore drill require an isolated staging project and user-configured GitHub Environment secrets. No service-role key should be pasted into chat or committed.
- The existing hosted Supabase project is treated as production. No backup export, hosted migration, Edge Function deployment, settings change, or production data operation is authorized by this section.
- Do not claim disaster-recovery readiness until a real backup artifact is confirmed and a restore has been completed and validated in isolation.
