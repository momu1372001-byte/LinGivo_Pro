# Lingivo v51 → React implementation traceability matrix

**Audit date:** 2027-01-01  
**Compared baseline:** `main` at the time of inspection (the PR base SHA is recorded in PR #22).  
**Reference baseline:** currently inspected Lingivo v51 product HTML plus any supplied v51-derived snapshots. These are evolving references, not a frozen specification; newer owner-approved versions must be incorporated and compared before requirements or schema are finalized.  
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


## 9. Additional direct inspection of the complete v51 HTML

The repository's `public/Lingivo-v51.html` was fetched and inspected directly (about 994 KB, 5,024 source lines; blob SHA `ba988599b094d9c22c65daeed22fd15316a1e312`). This adds important findings beyond the initial state summary.

### 9.1 v51 persistence and account keys

| Key / mechanism | Evidence in v51 | Treatment in target architecture |
|---|---|---|
| `he1` | Main learner state; XP, coins, streak, course position, favorites, learned words, story/dialogue state, inventory, avatar/theme, daily goal and premium demo fields | Import/migration source only. Split into normalized user domains and local guest state; don't preserve as a single authoritative cloud JSON blob. |
| `he_plus` | Custom words, SRS, daily activity log, font/speech/reading settings, weekly goal, best score, claimed rewards and achievement state | Split by domain into review, activity, preferences and achievement/reward state. Preserve algorithm/version metadata if needed. |
| `hx_a` | v51's custom account registry. Account objects include email, salt/hash material, recovery-code hash material and timestamps | **Do not migrate this credential model.** Supabase Auth must own identities, passwords, sessions, confirmation and recovery. Do not copy hashes, salts or recovery secrets into application tables. |
| `hx_d_<accountId>` | Per-account snapshot of `he1` and `he_plus`; `hx_d_guest` stores guest snapshot | Evidence that account isolation and guest transfer are product requirements. Replace with explicit guest→Supabase account merge and per-user cloud ownership. |
| `hx_own`, `hx_s` | Active account ID and local/session auth snapshot | Supabase Auth session is the target authority; local account identifiers must not become trusted user IDs. |
| `hx_mig` | One-time migration marker for legacy local learner state | Migration marker can inform client migration versioning, but should not be used as a substitute for a server-side idempotency record. |
| `hx_trial_used` | Local one-time trial marker | Client marker is not proof of entitlement or trial eligibility. Enforce trial eligibility server-side against verified account/provider state. |
| `hx_dq` | Daily challenge baseline and per-task claim flags | Candidate daily challenge progress and reward-claim records; claim operation must be idempotent and server-validated. |
| `hxai_s_<owner>` | AI session access/refresh token and expiry cached locally per owner | Supabase Auth should own application sessions. Never copy legacy access/refresh tokens into user profile tables. |
| `hxlv_cfg_<owner>` | AI persona, level, speaking speed, correction mode, Arabic help and user rules/preferences | Candidate AI preferences; decide account-wide vs per-device scope. User-entered rules need length limits and privacy handling. |
| `hxsp_d_<owner>` | Daily local counter for AI speaking session cap | Local UI throttling only; enforce actual quota server-side. |
| `hx_lang` | Selected application language | User preference, possibly device-specific. |
| `fxq` | One-shot sessionStorage navigation/transition flag | Ephemeral UI state; no database row. |

### 9.2 Additional learning state and product rules found in v51

- The `he_plus` state explicitly initializes `cw` (custom vocabulary), `srs`, `log` (daily XP/minutes/cards), `fs`, `rate`, `voice`, `th`, `rt`, `wg`, `best`, `claimed` and `ach`.
- SRS records use word-keyed review state with a box/level and due-time behavior in v51; the React implementation currently uses repetitions, interval days and next-review timestamp. These algorithms are not identical and must be versioned/decided before migration.
- Daily goals include explicit claim keys and rewards (e.g. daily XP/cards/minutes tasks); separate daily challenges track course/XP baselines and claim flags. Do not collapse all of these into a single generic “rewards” boolean.
- Course progression and immersion progression are different: `S.p` / course path, dialogue progress, dialogue stars/mastery, roleplay resume state, and story read/finished flags have distinct semantics.
- The main v51 code mutates XP/coins locally for story completion, dialogue completion, daily tasks, streak milestones, shop purchases, trial activation and other claims. These are product rules, not acceptable authorization rules: cloud rewards must be granted through trusted, idempotent server operations.

### 9.3 AI and correction data referenced by v51

The v51 AI gateway client calls Supabase REST resources named:
- `ai_conversations` — conversation metadata/history list.
- `ai_messages` — message history.
- `ai_corrections` — saved correction records.
- `ai_mistake_stats` — aggregated repeated mistake categories.

It also stores an AI conversation/session snapshot locally under `hxai_s_<owner>` and persona/configuration under `hxlv_cfg_<owner>`.

**Critical distinction:** these table names are references in the v51 HTML's configured remote AI service. They are not present in the two current repository migrations inspected for this audit, and no live Supabase project/schema was inspected. Do not assume these tables exist in the Supabase project currently configured for the React app. Verify service URL, deployed gateway and actual database schema before deciding whether to reuse, migrate or replace them. Also decide retention and deletion policy for AI prompts, corrections and messages.

### 9.4 Updated design blockers

1. Replace v51's local custom authentication and recovery flow with Supabase Auth; only migrate learner data, never password hashes, salts, recovery codes or old tokens.
2. Define guest snapshot ownership and a safe, idempotent guest-to-account merge. v51's `hx_d_<id>` proves account-specific snapshots were part of the reference behavior.
3. Confirm whether AI history/correction tables belong to the same Supabase project as the current React app. Inspect schema and RLS before reuse.
4. Reconcile the v51 SRS algorithm with the React SRS implementation; define an algorithm version and conversion rule for existing records.
5. Specify reward claim identities for story completion, dialogue completion, daily tasks, daily challenge, streak milestones, mystery chest and premium trial, so a replay/retry cannot grant duplicate XP/coins.
6. Separate global learner progress from device preferences and temporary session state.


### 9.5 Main v51 state field inventory requiring classification

A static property-reference scan of the full HTML found these fields accessed on the main learner object `S` (the object initialized from `he1`):  
`av, bd, bst, cc, chest, chp, cn, coins, cs, days, dl, dlg, dm, fav, favD, fw, goal, imd, iml, intro, inv, last, learned, lp, lr, mbd, mute, mw, mx, name, own, p, pc, pl, pr, ps, pru, pz, rd2, read, rec, rv, rvlog, rvs, sec, sl, stars, streak, sw, td, th, today, tu, ut, wd, x2cl, xp`.

This is a **field-reference inventory**, not a declaration that every field is persisted or has a settled meaning. Some are dynamically initialized by feature modules, and some may be transient. Before final schema design, trace every writer and reader and classify each as:
- durable user-owned state,
- derived/cached summary,
- content/catalog reference,
- device preference,
- temporary UI/session state,
- legacy compatibility field.

The extended object initialized under `he_plus` explicitly starts with:  
`cw, srs, log, fs, rate, voice, th, rt, wg, best, claimed, ach`.  
Its feature modules also derive values such as due cards, skills, weak units/words and mistake summaries; derived values should not automatically become columns.

### 9.6 Additional implementation caveats from the v51 scan

- The source has account-local data snapshots, but it also stores legacy credential hashes and refresh tokens in browser storage. These must not be copied to the new schema.
- v51 references AI REST tables and a gateway. Their existence/configuration is external to this repository's two migrations; confirm the actual project before reuse.
- The daily challenge `hx_dq`, daily tasks in `he_plus.claimed`, and achievement unlocks in `he_plus.ach` are separate state machines.
- Some feature modules use locally persisted state while other v51 modules make authenticated REST calls. A migration plan must identify the actual data owner and source of truth per workflow, not assume that every v51 feature is purely local.


## 10. Evolving reference versions — interpretation rule

The v51 material above is a baseline snapshot, not the final or exclusive product specification. The owner has newer developed HTML versions that may contain expanded, corrected, or redesigned workflows. When those versions are supplied, audit them as additional first-class evidence: inventory their screens/actions and persistence behavior, compare them with v51 and the current React implementation, and update statuses and data requirements accordingly. Do not mark features as out of scope solely because they are absent from v51. If two reference versions conflict, defer to the version explicitly designated current by the owner; otherwise record the conflict as unresolved. The database design must support the approved evolving product, not mechanically reproduce v51's storage model.


## 11. Consolidated current-code audit and execution implications

| Domain | Current repository finding | Execution implication |
|---|---|---|
| Runtime structure | React modular monolith; AppShell composes routes; many feature routes use shared FeatureWorkspace. | Keep modular monolith, but extract feature services/components incrementally before adding persistence. |
| Auth | Supabase Auth lifecycle is implemented. | Keep Auth as credential/session authority; add profile provisioning, account-scoped repositories and guest migration. |
| Onboarding | Wizard progress is local under hx_intro_d; final profile stored locally. | Define which onboarding fields are profile attributes, learning preferences or transient answers. |
| Lessons | JSON content pipeline and exercise engine work; exercise responses are in-memory; summary progress is local + cloud. | Add resumable/attempt records only where required; define best/latest/completion semantics. |
| Vocabulary/SRS | Favorites and review data are local; favorites table is unused by current view. | Integrate repository and sync; version SRS algorithm and migrate old schedules. |
| Stories/dialogues | Local he1 state holds reading, favorites, ratings, dialogue and roleplay progress, and some rewards. | Separate reading completion, dialogue progress, roleplay checkpoints and reward claims. |
| Progress/economy | XP/coins and shop ownership are client-mutated. | First security-critical milestone: server-authoritative idempotent ledger/transactions. |
| Achievements/daily tasks | Partial derivation and separate local claim concepts. | Define stable rule and claim IDs; prevent duplicate grants. |
| Notifications | Empty state only; no delivery/inbox backend observed. | Product decision required before schema or implementation. |
| Settings | Split across he1, settings key and language key. | Typed preference model with device/account scope. |
| Premium | Local demo trial only; real payments disabled. | Decide providers/platform billing and server entitlement verification before tables. |
| AI | Authenticated Edge Function and quota enforcement; no React chat-history persistence found. | Preserve server quota; add conversation persistence only after privacy/retention decision. |
| Backup/delete | Backup covers he1 only; account deletion cleanup covers selected keys. | Introduce versioned complete export/import and centralized data-cleanup registry. |

### Execution order recommended from this audit
1. **Foundation and identity isolation:** define canonical learner identity, guest namespace, account namespace, profile provisioning and migration/merge behavior. This prevents new features from adding more data to shared he1.
2. **Persistence boundary:** add typed domain repositories and local storage adapters; stop feature components from directly mutating he1 and multiple independent keys. Preserve offline use.
3. **Core learning data:** integrate favorites and design lesson progress/attempt summary contracts, then add SRS versioning and review sync.
4. **Trusted economy:** implement idempotent server-side reward and purchase operations before treating XP/coins/inventory as account-wide or valuable.
5. **Other product domains:** achievements/daily challenges, immersion checkpoints, story state, preferences and notifications according to confirmed product rules.
6. **Premium and AI history:** only after provider and privacy decisions.
7. **ERD/migrations and validation:** finalize relational model, RLS policies, Edge Function/RPC contracts, migrations and automated tests after domain rules are settled.

This order is a design recommendation, not authorization to deploy schema or modify production Supabase. Newer owner-developed HTML references must be compared before UI parity requirements are frozen.
