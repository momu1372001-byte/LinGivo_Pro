# Section 2 — Trusted lesson attempt implementation status

## Implemented on `database/implementation-free-plan`

- Added the server-only v51 answer key for the 25 published lessons and their 100 exercises.
- Added `lingivo-lesson-completion`, which verifies the caller's Supabase JWT, accepts only the v51 lesson revision, requires the complete unique question set, recomputes the score on the server, fingerprints the submitted payload, rejects changed-payload idempotency replays, and persists the verified attempt.
- The endpoint records verified lesson activity through the existing idempotent `record_learning_activity` RPC. Client-reported duration is retained as telemetry only and is not added to trusted active-time totals.
- Authenticated lesson completion now awaits the server result before updating the displayed/synchronized score. Guest completion remains local.
- Direct authenticated insert/update/delete access to `lesson_attempts` is revoked. Attempt numbering has a database uniqueness guard.
- Added a CI verifier that compares the server answer key with the actual v51 JSON lesson source. CI, TypeScript, ESLint, production build, and the answer-key verifier passed on commit `f8399fd4e0796bb2c277050228f868a47eefa3db`.

## Security boundary

This is server-side score recomputation and attempt-integrity validation, not a claim of anti-cheat. The published v51 lesson JSON also contains answer fields, so a determined client can inspect public content. The server prevents a client from simply submitting an arbitrary percentage, but cannot prove that a learner did not inspect public answers.

## Still open in Section 2

1. Define and implement server-authoritative lesson/story/dialogue reward orchestration using the exact approved reward policy; do not trust client XP, coin, or inventory deltas.
2. Implement trusted daily-task progress and claims using server-verifiable evidence for the v51 tasks (30 XP earned, 5 review cards, 5 minutes studied; each claim awards 10 coins). The five-minute task requires server-measured learning-session time; client duration is deliberately not accepted as trusted evidence.
3. Validate story and dialogue completion on the server before granting their existing rewards.
4. Add Edge Function integration tests for valid/invalid answer payloads, duplicate operation replay, changed-payload replay, cross-account access, and reward authorization.
5. Deploy migrations and functions to a designated non-production Supabase project, configure secrets there, and run live authenticated tests. No hosted Supabase changes have been made.
6. Run two-account/two-session synchronization tests including offline retry. CI/pgTAP does not prove live multi-device behavior.

Section 2 remains open until these release gates pass. No merge to `main` or production deployment is included.
