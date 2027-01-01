# Section 2 — trusted backend operations: implementation status

Date: 2027-01-01
Repository: `momu1372001-byte/LinGivo_Pro`
Branch: `database/implementation-free-plan`
Scope: activity/streak, lesson completion, XP/coins/rewards/inventory, daily challenges and AI quota.

## Current result

Section 2 is in progress. The first application integration gap has been closed in source: authenticated vocabulary reviews now invoke `lingivo-learning-activity` after the database review RPC commits successfully.

The review operation UUID is reused for both calls. If the Edge Function response is interrupted after the review event is saved, retrying the same review operation replays the idempotent review RPC and then retries activity recording. The activity RPC's operation receipt prevents double-counting.

No hosted Edge Function deployment or production database mutation was performed.

## Implemented and verified in source

### 1. Vocabulary review → activity/streak

- `applyVocabularyReview` remains the authenticated, atomic review RPC call.
- New `recordVocabularyReviewActivity` invokes `lingivo-learning-activity` with word ID, v51 revision and the same review operation UUID.
- The review UI now waits for activity recording before clearing its persisted pending operation. This preserves retry identity when activity recording fails.
- The Edge Function verifies the caller's JWT, then confirms the matching review event exists for that same user before invoking the service-role-only `record_learning_activity` RPC.
- The SQL RPC is idempotent and applies learner-local date/streak/shield rules.

### 2. AI quota

The earlier PR description overstated this as not connected. Inspection of `supabase/functions/lingivo-tutor/index.ts` shows the tutor already:
- validates the caller through Supabase Auth;
- derives the user ID from the verified token;
- invokes service-role-only `consume_ai_request`;
- enforces the configured daily limit before calling the AI provider.

The quota RPC uses `user_preferences.time_zone`, handles local midnight/DST boundaries, and falls back to UTC for invalid time zones. Existing pgTAP coverage is in `005_ai_quota_timezone_test.sql`.

Remaining AI operational work: verify deployed function configuration/secrets and test quota behavior against a non-production hosted Supabase project. The function currently consumes quota before the external AI request; failed provider calls may therefore still consume a quota unit. Product decision and possible reservation/refund semantics should be evaluated before changing this behavior.

## Existing backend primitives and their boundaries

### Activity and streak

- `record_learning_activity` accepts only `lesson_completed` or `review_completed`, is service-role-only, and uses an idempotency receipt.
- `007_activity_streak_v51_test.sql` covers permission boundaries, first activity, duplicate requests, changed-payload rejection, shield consumption, review-vs-lesson calendar semantics, and same-day streak behavior.
- The review activity path is now invoked by the app as described above.
- Lesson completion has no trusted app-facing event path yet.

### Economy and rewards

- `apply_economy_reward` is atomic and idempotent, service-role-only, and writes XP/coin ledgers plus inventory changes.
- `006_economy_reward_rpc_test.sql` covers privilege boundaries, ledger/inventory grants, idempotency, duplicate claims, changed-payload rejection and negative inventory rejection.
- It is intentionally a low-level trusted primitive: a server caller must validate reward source, amount, task completion and claim eligibility. It is not safe to expose directly to the browser.
- No verified server-side lesson-completion/reward orchestration endpoint is present yet.
- Story completion currently updates local v51 XP/coin values in the client. Those local values must not be treated as authoritative cloud balances.

### Lesson attempts and completion

- `LessonPlayer` calculates a score in the browser and calls `onComplete(lessonId, percentage)`.
- The completion callback currently does not provide answer-level evidence or a stable attempt operation ID to a trusted server endpoint.
- A browser-supplied percentage or `completed=true` must not be accepted as proof for XP, coins, streak or inventory rewards.
- The next implementation must define a content-revision-bound attempt contract, validate answers against trusted lesson content, enforce question count and duration limits, and use a stable idempotency key before issuing rewards.
- Do not deploy a client-trusting completion endpoint as a shortcut.

### Daily tasks and v51 daily challenge

- Existing `daily_task_progress` and `reward_claims` can represent the durable state.
- The v51 challenge snapshot includes baseline values and multiple claim flags; server-side task progress must be derived from validated lesson/review events, not browser-provided counters.
- A trusted claim endpoint still needs to validate task identity, local-day period, eligibility, reward configuration and idempotency before calling `apply_economy_reward`.

## Remaining work to close Section 2

1. Design and implement a trusted lesson-attempt/completion contract that validates answer-level evidence against versioned lesson content.
2. Add the app-facing Edge Function for validated lesson completion and trusted reward issuance; no browser-supplied XP/coin amounts.
3. Wire lesson UI to submit the validated attempt with a stable operation ID and handle retries without duplicate attempts/rewards.
4. Implement trusted daily-task/challenge progress and claim orchestration using verified activity records and the existing economy primitive.
5. Add Edge Function integration tests for review activity, lesson completion, reward claim authorization, idempotency, malformed payloads and cross-account isolation.
6. Verify AI quota and Edge Function secrets in a designated non-production Supabase project; do not deploy to production as part of this branch work.
7. Run app CI and database CI after implementation; separately perform live non-production integration tests.

## Safety

- No production Supabase migration or function deployment.
- No merge to `main`.
- PR #27 remains the isolated review vehicle.
- Existing local guest economy behavior is not upgraded into trusted cloud authority by this work.
