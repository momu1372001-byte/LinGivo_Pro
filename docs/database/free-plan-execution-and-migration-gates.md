# Lingivo database work — free-plan execution path

## Decision

Continue using the existing Supabase Free project. Do not create Supabase development branches or additional projects, and do not enable paid compute or add-ons.

## Isolation and safety

- Treat the existing hosted Supabase project as production.
- Keep all schema iteration and migration validation local until a dedicated no-cost environment is available.
- Do not run DDL, data writes, migration application, function deployment, or settings changes against the hosted project without explicit production-rollout approval.
- Do not copy production data into a local environment. Use synthetic fixtures and test Auth users only.
- Keep secrets out of Git and browser bundles. Use local environment files excluded by Git.

## Verified hosted-project baseline (2027-01-01)

- Project ref: `lsrmaunljwwgjsnawjjw`
- Status: `ACTIVE_HEALTHY`
- Postgres: 17.12
- Public application tables: none
- Applied migrations: none
- Deployed Edge Functions: none

These are read-only observations; no hosted database changes were made.

## Current repository findings

- The repository contains two SQL migrations dated 2026-12-28.
- The first migration creates profiles, lesson_progress, user_preferences, and vocabulary_favorites, plus triggers and owner RLS policies.
- The second migration creates ai_usage_events and a service-role-only quota RPC.
- The app currently reads/writes lesson_progress through `src/services/supabase/learningData.ts`.
- The existing quota function uses the database session's `date_trunc('day', now())`; this does not yet implement a learner-local timezone policy.
- The existing lesson progress key is `(user_id, lesson_id)`, while the proposed target contract includes content revision and richer attempt history. A compatibility/migration decision is required before changing this contract.

## Work sequence under Free

1. Finish source-backed data semantics and resolve product gates in the ERD contract.
2. Prepare local Supabase CLI workflow and generate migration files using `supabase migration new <name>` (do not hand-invent migration filenames).
3. Start a local Supabase stack and apply/test migrations locally using synthetic data.
4. Run RLS isolation tests with at least two users, including negative cross-user access tests.
5. Run schema advisors and validate Edge Function contracts locally.
6. Update app repositories and generated TypeScript database types only after schema contracts pass.
7. Keep hosted project unchanged until a separately approved production rollout.

## Current execution constraint

The connected hosted project is inspectable, but this execution environment does not currently have the Supabase CLI installed and cannot reach GitHub from the shell to clone the repository. Therefore no local database has been started and no migration file has been generated yet. Do not claim local migration tests have passed. The next implementation step is to establish a CLI-capable repository workspace, then generate and validate migrations locally.

## Completion criteria

The database phase is not complete until:
- migrations apply cleanly from an empty local database;
- schema and generated types match the repository;
- RLS tests prove user isolation;
- idempotency and transaction tests pass;
- app integration tests pass against the local stack;
- production rollout is separately approved and verified.
