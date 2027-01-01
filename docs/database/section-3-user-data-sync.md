# Section 3 — learner data synchronization

**Status:** implementation and CI verification in progress  
**Branch:** `database/implementation-free-plan`  
**PR:** #27  
**Safety:** this section changes repository code only. It does not deploy migrations or write to the hosted Supabase project.

## Synchronization contract

- Supabase Auth is the identity authority. Each queue is namespaced by the authenticated user ID; guest data remains in the guest namespace until the resumable import is verified.
- Guest import uses a SHA-256 snapshot fingerprint, bounded chunks, server-side payload validation, owner binding, idempotent replay and a final batch/item-count verification. Guest browser data is retained after import.
- Account settings, lesson progress, story/dialogue progress, content favorites and custom vocabulary have typed repositories. RLS or `auth.uid()`-scoped RPCs enforce ownership.
- Story/dialogue progress merges monotonically: completed state cannot be downgraded, positions/scores/counts cannot move backwards.
- Vocabulary review state is changed through the authenticated, idempotent v51 review RPC; it is not synchronized by trusting a browser-authored schedule.
- Economy balances, rewards, premium entitlements and server-measured activity are excluded from client snapshot synchronization. They remain server-authoritative.

## Offline and retry behavior

- Account settings, content favorites and story/dialogue progress use per-user local pending snapshots/queues.
- Lesson progress now also uses a per-user durable pending snapshot. Writes are queued before the cloud upsert, merged by maximum progress percentage and latest timestamp, and cleared only when the persisted queue still matches the request that succeeded.
- On authenticated session startup, guest import is attempted first. Only after that attempt settles are the account's pending synchronization domains replayed. This avoids racing the one-time guest import with ordinary account retries.
- Pending work is retried when the browser reports an online event and when the app becomes visible. Failed writes remain queued for another attempt.

## Implemented application touchpoints

- `src/features/auth/AuthProvider.tsx`: session-bound initialization, guest import, ordered retry and online/foreground retry lifecycle.
- `src/services/supabase/guestAccountImport.ts`: validated and resumable guest-to-account import.
- `src/services/supabase/learnerAccountData.ts`: profile/preferences load, save and pending retry.
- `src/services/supabase/learningData.ts`: lesson progress merge, durable pending queue, save and retry.
- `src/services/supabase/learnerContentSync.ts`: story/dialogue progress, content favorites and custom vocabulary sync.
- `src/services/supabase/vocabularyFavorites.ts`: vocabulary favorite reconciliation and offline mutation queue.
- `src/services/supabase/vocabularyReviewData.ts`: authenticated v51 review operations and review-state loading.
- `src/app/AppShell.tsx`, `src/features/workspace/FeatureWorkspace.tsx`, and `src/features/profile/ProfilePage.tsx`: application call sites for the repositories.

## Verification and remaining gates

- Existing pgTAP coverage verifies guest-import validation/replay, two-account isolation, content-favorite ownership, custom vocabulary ownership, and monotonic story/dialogue merges.
- CI must pass on the final section-3 commit, including TypeScript, ESLint, production build, content/storage checks, and the clean local Supabase migration/pgTAP/Edge Function suite.
- A real two-account hosted staging test is still an external gate. It requires the user-configured GitHub `supabase-staging` environment secrets and a manual staging workflow run. No production or hosted schema changes are authorized by this document.
- Device-level offline/online and cross-device behavior still requires an actual browser/device run against the isolated staging project. CI tests alone do not prove network-loss behavior in a real client.

## Explicit exclusions

- No raw XP/coin balances, inventory, local premium flags, client reward claims, AI transcripts, microphone recordings or roleplay conversation text are promoted as trusted account data.
- Device-only presentation preferences and transient onboarding state are not silently treated as durable cross-device account state.
- Production migration application, Edge Function deployment, and PR merge remain separate approval gates.
