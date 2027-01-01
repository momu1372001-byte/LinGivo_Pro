# Section 2 — Trusted learner activity and reward implementation status

## Implemented on `database/implementation-free-plan`

### Trusted lesson attempts and rewards
- Added a server-only v51 answer key for the 25 published lessons and their 100 exercises.
- Added `lingivo-lesson-completion`: verifies the caller's Supabase JWT, accepts only the v51 revision, requires every unique exercise answer, recomputes score and combo on the server, fingerprints submissions, rejects changed-payload idempotency replays, and persists attempt evidence.
- Authenticated lesson completion waits for server verification before updating synchronized score. Guest completion remains local.
- Revoked authenticated browser insert/update/delete access to `lesson_attempts`; attempt sequence numbers have a unique database guard.
- Server reward orchestration derives the lesson score and XP from verified answers. It applies the v51 50% Premium XP multiplier only when an active server entitlement exists.
- Ported server-side lesson coin bonuses: base completion, stars, combo, per-answer luck, first activity of the day, streak milestones, level-up, and supported achievement unlocks. Reward issuance and badge unlocks are idempotent.

### Daily tasks, mystery chests and active study time
- Added server-only `claim_v51_daily_task` and authenticated `lingivo-daily-task-claim`.
- The three daily tasks are derived from trusted XP ledger entries, persisted review events, and server-measured active seconds; each claim grants 10 coins.
- Added the v51 mystery chest every four verified lesson completions. Loot probabilities and reward amounts are selected by PostgreSQL, Premium coin doubling is entitlement-checked, and replaying a claim cannot issue a second reward.
- Added server-measured learning sessions with start/heartbeat/end RPCs and the `lingivo-learning-session` Edge Function. Authenticated lesson, story, roleplay-dialogue and vocabulary-review screens send heartbeats while visible. The database caps accepted heartbeat intervals and does not accept a client-supplied duration as trusted study time.

### Story and dialogue completion
- Added `learning_session_events` and a service-role-only event RPC. Browser clients cannot insert evidence rows directly.
- Story pages, regular dialogue lines, regular dialogue quiz answers, and roleplay dialogue turns are recorded against the authenticated user's active session.
- Story completion requires a completed measured session and recorded story-page evidence; it grants 15 XP and 5 coins once.
- Regular dialogue completion now uses the trusted endpoint and preserves its v51 five-coin reward without minting roleplay XP.
- Roleplay completion requires a completed measured session and a recorded dialogue turn; its trusted base reward is 20 XP and 5 coins.
- Authenticated story/dialogue reward amounts are no longer taken from browser-side XP/coin calculations. Guest flows retain their local behavior.

### Automated checks and staging workflow
- Added CI verification comparing the server answer key with the v51 JSON lesson source.
- Added pgTAP tests for session evidence, owner permissions, regular dialogue rewards, Premium multiplier, mystery chest idempotency, and v51 lesson bonuses.
- Added a local Edge Function integration test that creates two users and checks authentication, disallowed origins, cross-account session access, story and dialogue evidence, reward replay, and mystery chest replay.
- Added a manual-only `.github/workflows/deploy-supabase-staging.yml` workflow. It deploys migrations and the trusted learner Edge Functions to the GitHub environment named `supabase-staging`, then runs authenticated integration tests. It cannot target production through this workflow.

## Security boundaries and remaining product gaps
- Server score recomputation prevents arbitrary browser percentage claims, but it is not an anti-cheat guarantee: the published v51 JSON includes answer fields, so a determined client can inspect answers.
- Server-measured study time represents visible active sessions, not proof of human attention.
- Story-page and dialogue-turn events are authenticated and session-bound, but the server does not independently prove that the learner read every word or that each free-text roleplay response is semantically correct.
- The trusted roleplay reward currently grants the v51 base 20 XP and 5 coins. The old client-side variable roleplay XP/star/daily bonus formula has not been ported because its scoring evidence is not yet server-validated.
- The old v51 three-of-seven daily training plan (+25 coins) and challenge rewards remain local-only; their challenge outcomes are not yet submitted as server-verifiable answer evidence.
- The `cw3` custom-vocabulary and `sp10` speed-challenge achievements are not yet unlocked by the trusted evaluator because those source signals do not yet have a trusted persisted backend record.
- No hosted Supabase project has been modified. The staging workflow requires the GitHub environment secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
- Full two-account offline/online synchronization has not been run against a hosted staging project. The local Edge integration test covers account isolation and trusted reward replay, not the complete offline sync lifecycle.

## Release gates
1. Finish server-verifiable daily training-plan and challenge evidence, and port the remaining roleplay bonus formula without accepting client-supplied amounts.
2. Add trusted backend signals for the remaining custom-vocabulary and speed-challenge achievements.
3. Configure the `supabase-staging` GitHub environment secrets, manually run the staging workflow, and complete hosted authenticated and two-account offline-retry tests.

## Latest local verification
- On commit `0e73ed33148d9972af1b91c8224d529a3fdd56c8`, the push-triggered local database workflow completed successfully: migrations reset, generated database types committed, all 249 pgTAP assertions passed, Edge Functions started, and the authenticated two-user integration test passed.
- The pull-request workflow on the same commit also passed database type comparison, all 249 pgTAP assertions, and the authenticated Edge Function integration test. Cleanup was still running at the time this note was added.

Section 2 is not declared complete until these gates pass. No merge to `main` or production deployment is included.
