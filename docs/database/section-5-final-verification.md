# Section 5 — final database verification and acceptance

**Purpose:** execute the final repeatable checks for the database work from Sections 1–4.  
**Execution branch:** `database/implementation-free-plan`.  
**Release boundary:** passing repository CI is not permission to deploy or modify production.

## Automated verification inventory

The database workflow recreates a clean local Supabase stack from committed migrations, generates the TypeScript schema contract, compares it with the committed contract on pull requests, executes pgTAP, and runs authenticated Edge Function integration tests.

The current pgTAP suite contains 24 files:

1. Existing schema security.
2. Owner isolation.
3. Learner-domain security.
4. Learner-domain owner isolation.
5. AI quota and timezone.
6. Economy and reward RPC.
7. Activity streak.
8. Guest import.
9. Continuous content synchronization.
10. Lesson-attempt write boundary.
11. Trusted lesson attempts.
12. Lesson-attempt sequence guard.
13. Daily task claims.
14. Server-measured learning sessions.
15. Lesson completion rewards.
16. Story and dialogue rewards.
17. Regular dialogue completion reward.
18. Premium XP and mystery chest.
19. Content-session evidence.
20. Lesson bonus policy.
21. Speed challenge.
22. Custom vocabulary.
23. Roleplay scoring.
24. Account lifecycle and deletion cascade.

The Edge Function integration test covers missing authentication, disallowed origins, ownership isolation across two users, session evidence, measured time, replay/idempotency, reward accounting, speed challenge verification, custom vocabulary, and roleplay scoring.

## Acceptance gates

- [ ] All committed migrations apply cleanly to a fresh local Supabase database.
- [ ] Generated TypeScript database types match the committed schema contract.
- [ ] All pgTAP tests pass, including account-deletion cascade coverage.
- [ ] Edge Function integration tests pass against local Supabase.
- [ ] Main application CI passes: content verification, feature regression suites, security checks, dependency audit, TypeScript, ESLint, and production build.
- [ ] No generated secrets, local credentials, database dumps, or user data are committed.
- [ ] Hosted staging verification is performed only in an isolated project after the required GitHub Environment secrets are configured.
- [ ] Cross-account and offline/online synchronization are exercised against staging.
- [ ] Backup restoration is tested in isolation before disaster-recovery readiness is claimed.

## What repository CI can and cannot prove

A successful local CI run proves that the committed migrations and automated tests pass against the isolated Supabase version used by the workflow. It does not prove hosted project configuration, provider availability, real-device behavior, successful backup restoration, or production readiness.

The hosted staging workflow remains a manual gate and requires the `supabase-staging` GitHub Environment secrets. No secrets should be pasted into chat or committed to Git. A hosted backup/restore drill must be recorded separately with timestamp, artifact integrity, restored schema/data checks, RLS checks, and authenticated smoke-test results.

## Current execution note

The final acceptance status must be read from the latest GitHub Actions runs for the branch head. Do not treat queued, pending, cancelled, or failed runs as passing. If any gate fails, repair the cause and rerun the complete affected workflow before closing this section.
