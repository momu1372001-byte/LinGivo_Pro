# Lingivo database production rollout and rollback plan

Status: preparation only — **not approved or executed**.

The hosted Supabase project is treated as production. This document does not authorize migrations, data changes, function deployment, settings changes, or secret rotation.

## 1. Release gates

Do not begin a production rollout until all of the following are true:

- The complete migration set applies from an empty local PostgreSQL 17 database.
- The complete pgTAP suite passes, including owner isolation, grants, RPC authorization, idempotency and conflict tests.
- The app's TypeScript, ESLint, production build and regression checks pass on the exact release commit.
- Generated TypeScript database types match the schema generated from the exact migration set.
- Every Edge Function has been reviewed for JWT verification, owner derivation, bounded input, CORS, server-only secrets, timeouts and failure behavior.
- The release owner explicitly approves the target project and deployment window.
- A recoverable pre-release backup/export has been created and its restoration procedure has been verified in a non-production environment.

## 2. Preflight and backup

1. Record the target Supabase project reference, project status, PostgreSQL version, applied migration list and deployed function versions.
2. Confirm the target project is the intended project; do not rely on a remembered project reference.
3. Capture a schema-only dump and a data backup/export using the backup capability actually available on the selected plan.
4. Confirm that the backup includes Auth-linked application data and all affected public tables. Do not export secrets into Git.
5. Verify that the backup can be restored to an isolated project/database before the production window.
6. Record the current app release SHA, migration set, function versions and environment variable names.
7. Confirm the app can continue in local/guest mode if cloud requests are temporarily unavailable.

## 3. Ordered rollout

Apply migrations in timestamp order, without editing or reordering historical migrations:

1. `202612280001_initial_user_data.sql`
2. `202612280002_ai_usage_limits.sql`
3. `20270101123918_lingivo_learner_domains_v1.sql`
4. `20270101132706_lingivo_ai_quota_timezone_v1.sql`
5. `20270101132708_lingivo_economy_reward_rpc_v1.sql`
6. `20270101132903_lingivo_activity_streak_v51_v1.sql`
7. `20270101140000_lingivo_guest_import_v1.sql`
8. `20270101153000_lingivo_continuous_content_sync_v1.sql`

For each migration:
- verify the expected predecessor migration is recorded;
- apply one migration at a time;
- verify the resulting objects, constraints, indexes, grants, RLS policies and function signatures;
- stop on any unexpected difference; do not skip or manually edit a failed migration.

After schema application:
- deploy only the reviewed Edge Functions that are required by the release;
- configure secrets through the Supabase secret manager, never through Git or browser variables;
- confirm the existing AI function uses the timezone-aware quota contract before enabling it;
- publish the app only after the database contract and generated client types agree.

## 4. Post-release validation

Use synthetic or designated test accounts to verify:

- authenticated user A cannot read, insert, update or delete user B's private rows;
- story/dialogue progress and content favorites survive sign-out/sign-in and a second-device session;
- offline favorite and progress queues replay after reconnection without duplicates or progress regression;
- settings and locale changes persist across sessions;
- custom vocabulary is owner-scoped and cannot be written with a forged owner ID;
- review events and SRS state remain idempotent;
- no browser role can directly grant XP, coins, inventory, rewards, streaks or entitlements;
- AI quota boundaries use the learner's configured time zone and handle daylight-saving transitions;
- guest import can be retried without deleting local guest data or importing into another account.

Monitor database errors, Edge Function errors, auth failures, queue growth, quota rejections and latency during the observation window.

## 5. Rollback strategy

The migrations are additive. Prefer an application rollback or a forward database fix over destructive schema rollback.

### Application rollback
- Stop the rollout and disable the new app release.
- Restore the previous known-good app deployment.
- Keep additive database objects in place while investigating; the previous app should continue using its existing tables and local fallback.
- Do not remove columns, tables, policies or RPCs that may already contain learner data.

### Edge Function rollback
- Re-deploy the last known-good function version or disable the new function route.
- Keep server secrets server-side and do not rotate/delete secrets unless the incident requires it.
- Verify that the app returns to its documented local fallback behavior.

### Database incident
- Do not run ad-hoc destructive SQL, ownership changes or broad policy rewrites.
- For a schema defect, stop dependent writes and prepare a reviewed forward-fix migration.
- For confirmed data corruption, use the verified backup/restore procedure only after explicit incident approval. Record the recovery point and expected data-loss window before restoring.
- If restoration is unavailable or unverified, preserve the affected database and escalate rather than attempting an untested destructive rollback.

## 6. Explicit non-actions

This plan has not:
- applied any migration to the hosted Supabase project;
- deployed or enabled any Edge Function;
- changed production settings or secrets;
- copied production learner data into local CI;
- merged PR #27 or changed `main`.

Production rollout remains a separate approval decision after local acceptance and backup verification.
