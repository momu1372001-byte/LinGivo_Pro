# Lingivo v51 → React implementation traceability matrix

**Audit date:** 2027-01-01  
**Compared baseline:** `main` at the time of inspection (the PR base SHA is recorded in PR #22).  
**Reference:** approved Lingivo v51 product HTML; the source implementation in this repository is also checked where it preserves v51 local state conventions.  
**Status key:** Implemented = working feature path exists; Partial = some behavior exists but persistence/integration/coverage is incomplete; Placeholder = route/screen exists but not the promised end-to-end capability; Not observed = no implementation found in inspected source.  
**Important:** “Implemented” does not mean production-ready, cloud-synchronized, or security-reviewed.

## 1. Identity, onboarding and profile

| Workflow / data | v51 behavior or source state | Current React evidence | Status | Data-design implication |
|---|---|---|---|---|
| Guest onboarding | Creates/updates learner name, daily goal, level, language/learning intent; initial learner state under `he1` | `V51Intro`, `persistV51Profile` in `V51Chrome.tsx`; persists `he1` locally | Partial | Guest profile is local-first. Define a versioned guest snapshot and explicit guest→account merge; don't create cloud profile until identity exists. |
| Auth identity | Sign-up, sign-in, sign-out, password recovery/update | `AuthProvider.tsx` uses Supabase Auth | Implemented (auth only) | Supabase Auth owns credentials/session. Profile table stores app metadata only. |
| User profile | Name, goal, avatar, theme, XP, coins, streak, study time, progress, owned items | `ProfilePage.tsx` reads/writes `he1`; `PROFILE_KEY` also stores a small duplicate profile snapshot | Partial | Consolidate profile fields and avoid two competing sources of truth. Decide which fields belong in `profiles` vs preferences/progress. |
| Account data isolation | User-scoped progress key exists for lesson progress; main `he1` state remains global | `lingivo.lesson-progress.v1.user.<id>` but `he1` remains a shared browser key | Partial / risk | Scope all learner state by guest/account identity or introduce a safe migration namespace. Define sign-out and shared-device behavior. |
| Password and account deletion | Recovery/update and delete account | Auth provider + `delete-account` Edge Function; profile deletion calls function then clears selected local keys | Partial | Verify cascade/storage cleanup and deletion of all future user-owned tables. Never expose admin credentials client-side. |

## 2. Learning, lesson attempts and content

| Workflow / data | v51 / source state | Current React evidence | Status | Data-design implication |
|---|---|---|---|---|
| Content catalog | Units, lessons, exercises, vocabulary, stories, dialogues, media | Versioned JSON under `src/content/**/v51`, typed schemas, manifest loader/registry | Implemented as content pipeline | Keep authored catalog in versioned JSON/remote manifest; use stable IDs and content version metadata. Do not mirror every content row into user tables. |
| Lesson player | Exercise answers, correctness, completion percentage | `LessonExperience.tsx`, `lessonEngine.ts`; answers live in component state during attempt | Partial | Current attempt details are not persisted. Decide whether to persist only summary or attempt/response records; minimize telemetry. |
| Lesson progress | `he1.p`, stars; separate React progress key stores percentage + completion timestamp | `AppShell.tsx` local progress and `learningData.ts` sync to `lesson_progress` | Partial | Existing table covers latest summary only. Define in-progress/completed semantics, best/latest score, attempts, time spent and idempotent completion. |
| Immersion/dialogue path | `he1.lp`, `favD`, `lr`, `cs`, `cc`, `chp`; roleplay progress, stars, count, paused conversations | `FeatureWorkspace.tsx` stores these in `he1` | Partial | Distinguish dialogue favorites, step progress, ratings, mastery, attempts and resumable conversation state. Cloud sync rules and retention required. |
| Story reading | `he1.fav`, `read`, `rd2`; reading completion awards XP/coins | `StoryView` persists state in `he1`; quiz explicitly not connected to original exercise engine | Partial | Model story read/favorite/completion separately; rewards must be server-authoritative and claimed once. Story quiz remains unimplemented. |
| Vocabulary favorites | v51 stores favorites in learner state | `VocabularyView` uses `lingivo.vocabulary-favorites.v1`; existing `vocabulary_favorites` table is not called by this view | Partial | Integrate local-first favorites with existing table; handle stable content IDs and guest/account merge. |
| Learned words / mistakes | `he1.learned` and related learner state | Some profile counters read `learned`; no complete per-word learning history service observed | Partial / not fully mapped | Need distinguish learned/mastered state, mistakes and source context; avoid inventing detailed event capture until product rules are specified. |
| SRS review | `he_plus.srs` in reference; current implementation has repetitions, interval days and next review time | `lingivo.vocabulary-review.v1` in `FeatureWorkspace.tsx`; localStorage only | Partial | Candidate per-user review state keyed by stable word ID; document algorithm version, due-date timezone semantics and optional review event history. |

## 3. Progress, goals, streaks and rewards

| Workflow / data | v51 / source state | Current React evidence | Status | Data-design implication |
|---|---|---|---|---|
| XP and daily XP | `he1.xp`, `today`, `td`, `last`; story and immersion completion mutate balances locally | Story/immersion code writes XP directly to `he1`; profile reads it | Partial / unsafe for valuable balances | Use server-authoritative append-only XP ledger or idempotent reward claims; derive balance. Preserve offline pending reward intents. |
| Coins | `he1.coins`; shop and story/dialogue reward paths update it locally | Profile shop deducts coins in client; story/dialogue award coins in client | Partial / unsafe | Coin ledger and transactional purchase/reward RPC required. Client must never authoritatively grant or spend currency. |
| Streak / active days | `he1.streak`, `last`, `days`; profile displays weekly activity | Read/display exists; no central streak calculation/sync service observed | Partial | Define timezone/day boundary, grace/shield behavior and offline reconciliation before schema. |
| Daily goal | `he1.goal`; profile goal picker | Profile stores in `he1`; other profile/settings snapshot also exists | Partial | User preference with validated allowed values; daily aggregate should be separate from goal configuration. |
| Daily chest / rewards | `he1.chest`, inventory and reward display | Rewards page displays chest state; no verified claim workflow in current workspace | Placeholder / partial | Need reward catalog/rules and idempotent claim records only after claim semantics are confirmed. |
| Achievements | Definitions in `v51-achievements` content; unlock state in `he_plus.ach/claimed` reference | `AchievementsView` derives a limited supported set from current XP/coins/streak/progress; unsupported achievements are not tracked | Partial | Keep achievement definitions in JSON; persist user unlock timestamps/claims only if they must survive across devices. Specify rule version. |
| Activity/statistics | `he_plus.log`, counters and profile stats | Progress/profile derive from local `he1`, `he_plus`, and lesson progress | Partial | Prefer daily aggregates and derived totals; avoid storing duplicate totals unless required for performance or auditability. |

## 4. Shop, inventory, notifications and preferences

| Workflow / data | v51 / source state | Current React evidence | Status | Data-design implication |
|---|---|---|---|---|
| Shop catalog | Themes, avatars, hints/shields and prices | Static `SHOP` catalog in `ProfilePage.tsx` | Implemented as local catalog | Keep catalog as versioned content/config unless admin editing is required. Add stable product IDs and catalog version. |
| Shop purchase / ownership | `he1.own`, `av`, `th`, `inv` | `buy()` deducts local coins and changes local ownership/equipment | Partial / unsafe | Separate catalog, ownership, equipped selection and transaction ledger. Server validates price and balance; offline purchase queue needs explicit policy. |
| Notifications | v51 notification settings/surfaces | Profile notifications sheet currently says no new notifications; no inbox/delivery persistence observed | Placeholder | Clarify local reminders vs in-app inbox vs push delivery. Only create notification tables for the chosen capabilities. |
| Preferences | Language `hx_lang`, theme, font, audio and reading settings | `he1.th`, `hx_lang`, `lingivo.user-settings.v1`, workspace settings key; existing `user_preferences` table not integrated in inspected UI | Partial | Normalize stable preferences and validate JSON schema/version. Decide per-device vs account-wide preferences. |
| Profile backup / restore | Export/import learner state | Profile exports/imports `he1` JSON only | Partial | Define export schema version, validation, supported fields and merge/replace semantics; don't treat backup as cloud sync. |

## 5. Premium, AI and media

| Workflow / data | v51 / source state | Current React evidence | Status | Data-design implication |
|---|---|---|---|---|
| Premium/trial | Premium offer and trial state (e.g. `he1.pru`) in reference; profile trial button changes local state and grants coins/theme | Profile offers a 7-day trial by writing local `pru`; app config says `premiumPaymentsReal: false`; premium route says no provider/status | Placeholder / local demo only | Do not treat client trial state as entitlement. Choose payment provider/platforms, webhook verification and server entitlement source before schema. |
| AI tutor | Conversation messages are React component state; caller must be signed in | `AiTutorPage` and `aiTutor.ts`; Edge Function enforces daily usage quota via `ai_usage_events` | Partial | Usage accounting exists server-side; chat persistence is not observed. Decide whether to store conversations; define privacy/retention before doing so. |
| Speech/listening/pronunciation | Speech/audio adapters exist; speech practice UI uses browser/native service | Speech practice and audio services; no persistent attempt/score model observed | Partial | Persist only meaningful practice summaries/scores if product requires cross-device history. Raw microphone audio should not be stored by default. |
| Media storage | JSON content references URL/bundled/emoji media | Content schema and generic remote manifest; no verified Supabase Storage integration | Partial | Keep media files out of relational tables; decide Storage buckets, public/private access, signed URLs and lifecycle only when required. |

## 6. Local persistence inventory observed in current source

| Key / location | Observed purpose | Notes |
|---|---|---|
| `he1` | Main v51 learner snapshot: profile, XP, coins, streak, course progress, favorites, story state, immersion state, inventory and premium demo state | Global key, not user-namespaced; several components mutate different subsets. |
| `he_plus` | Extended learning state including activity log and reference SRS/achievement fields | Used in profile activity log; additional v51 state requires exact field-level trace. |
| `lingivo.lesson-progress.v1` | Guest lesson progress | Local-first. |
| `lingivo.lesson-progress.v1.user.<userId>` | Signed-in lesson progress | Synced to `lesson_progress`; key-scoped by user. |
| `lingivo.vocabulary-favorites.v1` | Current vocabulary favorites | Separate from `he1.fav`; not synced in inspected component. |
| `lingivo.vocabulary-review.v1` | SRS repetition, interval and next review time per word | Local only. |
| `lingivo.user-profile.v1` | Display name and daily goal snapshot | Duplicates fields held in `he1`. |
| `lingivo.user-settings.v1` | Font, motion, translation and audio settings | Local only in inspected workspace. |
| `hx_lang` | Selected UI language | Local only. |

## 7. Database readiness conclusions

### Reuse existing foundation
- `profiles`: retain as the application profile linked 1:1 to `auth.users`; extend only after field ownership is clarified.
- `lesson_progress`: retain as a summary table but define whether it means latest completion, current state or best state. It is not a full attempt history.
- `user_preferences`: retain as a versioned preference document or normalize fields where cross-device behavior/querying requires it.
- `vocabulary_favorites`: integrate it with the local-first favorites flow.
- `ai_usage_events` + quota RPC: retain server-side quota enforcement and review data minimization.

### Do not create final tables yet
- Shop purchase, coin/XP ledgers, streak history, achievements, notification inbox, subscriptions and detailed exercise attempts need explicit business rules and/or provider decisions.
- The current source includes local/demo behavior that must not be promoted into trusted server state (especially coins, purchases and premium trial).
- Guest-to-account merge, account switching, and multi-device conflict resolution are blockers for reliable sync design.

### Next required audit pass
1. Inspect the v51 source's full key writers/readers for `he1` and `he_plus`, including all dynamic properties and account/backup flows.
2. Compare each v51 workflow with the React implementation and mark unsupported, partial and demo-only behaviors.
3. Define acceptance rules for guest migration, lesson score semantics, economy idempotency, SRS algorithm, streak timezone, notifications, subscription provider and privacy retention.
4. Only then prepare an ERD and migration plan. Do not apply migrations to a live Supabase project until the design is reviewed and approved.

## 8. Scope and limitations

This matrix is grounded in the inspected repository source and v51-derived state already identified in the first audit. It is not a claim that every v51 HTML interaction has been exhaustively executed or that the full HTML source has been statically mapped line-by-line. Some v51 dynamic state writers may be outside the currently inspected source ranges; those remain an explicit audit item. No live Supabase project was accessed, and no migration was applied.
