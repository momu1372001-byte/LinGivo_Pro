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

### Story, dialogue and roleplay completion
- Added `learning_session_events` and a service-role-only event RPC. Browser clients cannot insert evidence rows directly.
- Story pages, regular dialogue lines, regular dialogue quiz answers, and roleplay dialogue turns are recorded against the authenticated user's measured session.
- Story completion requires a completed measured session and recorded story-page evidence; it grants 15 XP and 5 coins once.
- Regular dialogue completion uses the trusted endpoint and preserves its v51 five-coin reward without minting roleplay XP.
- Added a server-side answer-pattern key for all 56 published v51 immersion dialogues, with CI verification against the source JSON.
- Roleplay responses are checked against the server-held v51 patterns. The server computes word count, match status, hint use, trust, stars, XP, and coins; raw response text is not persisted.
- Roleplay turn evidence is unique per user/dialogue/turn and survives pausing and resuming across measured sessions. Hint requests are recorded server-side and cannot be added after a turn has been submitted.
- Ported the v51 variable roleplay reward formula: 20 base XP, per-turn XP, trust-based stars, first lesson-dialogue progress bonus, and a once-per-local-day coin bonus where the v51 lesson-dialogue path applies.
- Authenticated story/dialogue reward amounts are no longer taken from browser-side XP/coin calculations. Guest flows retain their local behavior.

### Speed challenge and custom vocabulary achievements
- Added `lingivo-speed-challenge`: the server selects ten questions, keeps answer keys out of the client response, enforces the 60-second attempt window, recomputes the score, and issues idempotent XP/coin rewards.
- Ten verified speed-challenge attempts unlock `sp10` on the server.
- Added `lingivo-custom-vocabulary` and a typed client service. It reuses the existing `user_custom_vocabulary` table rather than creating a duplicate table.
- Three distinct custom words unlock `cw3` and its 10-coin bonus on the server. The pre-existing authenticated `upsert_user_custom_vocabulary` RPC remains compatible but now routes through the same trusted evaluator.
- The authenticated achievements view reads these unlocks from the server rather than treating them as unsupported local-only achievements.

### Automated checks and staging workflow
- Added CI verification comparing the server lesson and roleplay answer keys with their v51 JSON sources.
- Added pgTAP coverage for measured sessions, owner permissions, regular dialogue rewards, Premium multiplier, mystery chest idempotency, lesson bonuses, speed challenge rewards and `sp10`, custom vocabulary and `cw3`, and variable roleplay scoring across paused sessions.
- Added a local Edge Function integration test that creates two users and checks authentication, disallowed origins, cross-account session access, story/dialogue evidence, roleplay scoring and hint evidence, speed challenge scoring and zero-score behavior, custom vocabulary (including the legacy RPC), and idempotent reward replay.
- Added a manual-only `.github/workflows/deploy-supabase-staging.yml` workflow. It deploys migrations and the trusted learner Edge Functions to the GitHub environment named `supabase-staging`, then runs authenticated integration tests. It cannot target production through this workflow.

## Security boundaries and remaining product gaps
- Server score recomputation prevents arbitrary browser percentage claims, but it is not an anti-cheat guarantee: the published v51 JSON includes answer fields, so a determined client can inspect answers.
- Server-measured study time represents visible active sessions, not proof of human attention.
- Roleplay response matching reproduces the published v51 pattern rules; it is not semantic evaluation of arbitrary language.
- The old v51 three-of-seven daily training plan (+25 coins) and the remaining non-speed mini-game/challenge reward paths are still local-only. Their outcomes do not yet have complete server-verifiable evidence.
- The speed-challenge and custom-vocabulary backend services are present, but their complete user-facing challenge/custom-word screens are not part of this database section.
- No hosted Supabase project has been modified. The staging workflow requires the GitHub environment secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
- Full two-account offline/online synchronization has not been run against a hosted staging project. The local Edge integration test covers account isolation and trusted reward replay, not the complete offline sync lifecycle.

## Release gates
1. Finish server-verifiable evidence and reward paths for the three-of-seven daily training plan and the remaining mini-game/challenge types.
2. Configure the `supabase-staging` GitHub environment secrets, manually run the staging workflow, and complete hosted authenticated and two-account offline-retry tests.

## Latest local verification
- On commit `814a8e5`, the pull-request database workflow completed successfully: local migrations reset, committed database types matched the migrated schema, pgTAP passed, and the authenticated two-user Edge Function integration test passed.
- The regular CI workflow on the same commit passed answer-key verification, TypeScript, ESLint, and the production build.
- The push-triggered database workflow on the same code commit also completed successfully, including local migration reset, database type generation/verification, pgTAP, and the authenticated Edge Function integration test.

Section 2 is not declared complete until the release gates above pass. PR #27 remains unmerged; no production deployment is included.
