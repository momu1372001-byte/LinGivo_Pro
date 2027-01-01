# Section 2 — Trusted learner activity and reward implementation status

## Implemented on `database/implementation-free-plan`

### Trusted lesson attempts and rewards
- Added a server-only v51 answer key for the 25 published lessons and their 100 exercises.
- Added `lingivo-lesson-completion`: verifies the caller's Supabase JWT, accepts only the v51 revision, requires every unique exercise answer, recomputes the score and combo on the server, fingerprints submissions, rejects changed-payload idempotency replays, and persists attempt evidence.
- Authenticated lesson completion waits for server verification before updating the synchronized score. Guest completion remains local.
- Revoked authenticated browser insert/update/delete access to `lesson_attempts`; attempt sequence numbers have a unique database guard.
- Added a server-only lesson reward orchestrator. It derives the deterministic v51 base reward from verified answers: 10 XP per correct answer, 10 perfect-score XP, combo XP, 5 base coins, 2 coins per earned star, and the v51 5-combo coin bonus. One completion reward is granted per learner/lesson.

### Daily tasks and active study time
- Added server-only `claim_v51_daily_task` and authenticated `lingivo-daily-task-claim`.
- The task policy matches v51: earn 30 XP, review 5 cards, study 5 minutes; each successful claim grants 10 coins.
- XP progress is read from the trusted XP ledger; review progress is read from persisted vocabulary review events; study time is read from server-maintained activity seconds.
- Added server-measured learning sessions with start/heartbeat/end RPCs and the `lingivo-learning-session` Edge Function. Authenticated lesson, story, roleplay-dialogue and vocabulary-review screens send a heartbeat every 30 seconds while visible. The database caps accepted heartbeat intervals and does not accept client-supplied duration as trusted study time.
- Connected the Rewards screen to the daily-task claim endpoint and to the trusted XP/coin ledgers.

### Story and dialogue rewards
- Added `lingivo-content-completion` and a service-role-only reward RPC.
- Story completion requires a matching completed server-measured story session and grants the source story reward of 15 XP and 5 coins once.
- Roleplay dialogue completion requires a matching completed server-measured dialogue session and grants a base reward of 20 XP and 5 coins once.
- Authenticated story and roleplay-dialogue reward amounts are no longer taken from browser-side XP/coin calculations. Guest flows retain their local behavior.

### Automated checks
- Added a CI verifier comparing the server answer key with the v51 JSON lesson source.
- CI passed on commit `7da0e9b880dbed2c5453f8c59904750fe2d645e2`; later CI runs are being checked after the story/dialogue changes.
- Database verification for the new daily-task, session and reward migrations/tests is still pending and must pass before this work is accepted.

## Security boundary and known limitations
- Server score recomputation prevents arbitrary browser percentage claims, but it is not an anti-cheat guarantee: public v51 JSON also contains answer fields, so a determined client can inspect the answers.
- Server-measured study time represents visible active sessions, not proof of human attention.
- Story/dialogue completion currently verifies a matching server-measured session and minimum active time; it does not yet validate each story page or dialogue turn as a server-recorded content event.
- The roleplay dialogue base reward does not yet include the full browser-era variable XP, star, progress, or daily bonus formula. The premium multiplier, first-day streak, level-up/achievement and random luck bonuses are also not yet ported.
- The regular non-roleplay dialogue lesson screen does not yet use the measured-session completion endpoint.

## Still open in Section 2
1. Add server-recorded story-page and dialogue-turn evidence, and integrate the regular non-roleplay dialogue flow, before treating all story/dialogue completion claims as fully validated.
2. Complete the remaining v51 bonus reward policy, including premium entitlement checks and daily streak/level/achievement/luck bonuses, without accepting client-supplied amounts.
3. Add Edge Function integration tests for valid/invalid lesson answers, replay and changed-payload behavior, cross-account access, task claims and reward authorization. Current pgTAP tests cover database permissions, idempotency, reward ledgers and session timing, but do not execute the Edge Functions end-to-end.
4. Deploy migrations/functions to a designated non-production Supabase project, configure secrets there, and run live authenticated tests. No hosted Supabase changes have been made.
5. Run actual two-account/two-session synchronization tests including offline retry.

Section 2 remains open until these release gates pass. No merge to `main` or production deployment is included.
