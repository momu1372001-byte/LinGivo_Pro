# Section 2 — Trusted learner activity and reward implementation status

## Implemented on `database/implementation-free-plan`

### Trusted lesson attempts and rewards
- Added a server-only v51 answer key for the 25 published lessons and their 100 exercises.
- Added `lingivo-lesson-completion`: verifies the caller's Supabase JWT, accepts only the v51 revision, requires every unique exercise answer, recomputes the score and combo on the server, fingerprints submissions, rejects changed-payload idempotency replays, and persists attempt evidence.
- Authenticated lesson completion waits for server verification before updating the synchronized score. Guest completion remains local.
- Revoked authenticated browser insert/update/delete access to `lesson_attempts`; attempt sequence numbers have a unique database guard.
- Added a server-only reward orchestrator. It derives XP and coins from verified answers using the deterministic v51 base completion rules: 10 XP per correct answer, 10 perfect-score XP, combo XP, 5 base coins, 2 coins per earned star, and the v51 5-combo coin bonus. One completion reward is granted per learner/lesson.
- This does not yet include every v51 bonus path (premium multiplier, first-day streak bonus, level-up/achievement bonuses, or random luck rewards); those remain explicit policy work rather than being trusted to the client.

### Daily tasks and active study time
- Added server-only `claim_v51_daily_task` and the authenticated `lingivo-daily-task-claim` Edge Function.
- The task policy matches v51: earn 30 XP, review 5 cards, study 5 minutes; each successful claim grants 10 coins.
- XP progress is read from the trusted XP ledger; review progress is read from persisted vocabulary review events; study time is read from server-maintained activity seconds.
- Added server-measured learning sessions with start/heartbeat/end RPCs and the `lingivo-learning-session` Edge Function. The authenticated lesson screen sends a heartbeat every 30 seconds while visible. The database caps accepted heartbeat intervals and does not accept a client-supplied duration as trusted study time.
- Connected the Rewards screen to the daily-task claim endpoint and to the trusted XP/coin ledgers.

### Automated checks
- Added a CI verifier comparing the server answer key with the v51 JSON lesson source.
- CI passed on commit `7da0e9b880dbed2c5453f8c59904750fe2d645e2`, including content extraction, answer-key parity, TypeScript, ESLint, dependency audit and production build.
- Database verification for the new daily-task, session and lesson-reward migrations/tests is still running and must pass before this work is accepted.

## Security boundary and known limitations
- Server score recomputation prevents arbitrary browser percentage claims, but it is not an anti-cheat guarantee: public v51 JSON also contains answer fields, so a determined client can inspect the answers.
- Server-measured study time is more reliable than client duration but still represents visible active sessions, not proof of human attention.
- The session timer is currently wired to authenticated lesson screens. Story, dialogue and review session time is not yet integrated.

## Still open in Section 2
1. Move story and dialogue completion rewards behind server validation. Story and dialogue progress currently still has client-side completion/reward logic; the new server lesson reward path does not make those flows trusted.
2. Integrate measured sessions with stories, dialogues and review so the five-minute daily task reflects the intended study activities, not lessons alone.
3. Complete the remaining v51 bonus reward policy, including premium entitlement checks and daily streak/level/achievement/luck bonuses, without accepting client-supplied amounts.
4. Add Edge Function integration tests for valid/invalid lesson answers, replay and changed-payload behavior, cross-account access, task claims and reward authorization.
5. Deploy migrations/functions to a designated non-production Supabase project, configure secrets there, and run live authenticated tests. No hosted Supabase changes have been made.
6. Run actual two-account/two-session synchronization tests including offline retry.

Section 2 remains open until these release gates pass. No merge to `main` or production deployment is included.
