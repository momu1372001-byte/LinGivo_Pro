# Lingivo — Database Requirements Audit (Phase 1)

**Status:** Initial evidence-based inventory; not a database schema and not approval to apply migrations.  
**Reference baseline:** `public/Lingivo-v51.html` and supplied v51-derived HTML snapshots are working references, not a frozen specification or product ceiling. The product owner may provide newer, evolved versions; those must be reviewed and incorporated, with conflicts resolved in favor of the explicitly designated latest product reference.  
**Repository baseline:** `main` at `302410e683b1d847cae4afa17cc737fa89b1a466`.  
**Working branch:** `docs/database-requirements-audit`.

## 1. Purpose and rules

### Reference-version policy

The HTML files are **evolving product references**, not immutable specifications. `Lingivo-v51.html` is the currently inspected baseline only. The owner has newer developed versions and may supply further revisions; when supplied, each version must be inventoried, compared against the current repository and earlier references, and treated as a potential source of additional or changed requirements. Do not assume a feature is out of scope merely because it is absent from v51, and do not treat a v51 behavior as mandatory if a newer approved version intentionally changes it. Record the exact file/version and evidence behind each decision. Where references conflict, use the owner's explicitly designated current version; if designation is unclear, flag the conflict rather than guessing.


This audit identifies the product data domains that the eventual Supabase design must support. It distinguishes:

1. **Reference behavior** — functionality and data visible in the v51 HTML.
2. **Current implementation** — functionality and persistence actually present in the React/TypeScript repository.
3. **Target data requirement** — data that needs a durable model if/when the feature is rebuilt.

The HTML is a behavioral and product reference, not a database schema. Its local-storage object shapes must not be copied mechanically into SQL tables. In particular:
- Authentication credentials belong to Supabase Auth, not custom application tables.
- UI-only state (open sheet, current tab, animation state, temporary exercise answer) is not automatically persistent domain data.
- Learning content (units, lessons, stories, dialogues, vocabulary, exercises) remains versioned JSON/content assets unless a specific operational requirement justifies relational storage.
- A guest must be able to learn offline. Cloud synchronization is an enhancement for authenticated users, not a prerequisite for opening lessons.
- No production Supabase project or migration application has been verified in this audit.

## 2. Evidence from v51

### 2.1 Main learner state

The reference initializes its main learner state under local-storage key `he1`. The initial state includes:

- `xp`, `coins`, `streak`, `last`, `sec`, `p`
- `fav`, `learned`, `read`, `dlg`, `favD`
- `name`, `goal`, `inv` (including `shield` and `hints`)
- `av`, `th`, `own`, `days`, `chest`

The same object is extended by runtime features with additional fields, including learning/activity counters, daily goals, review-related data, mastery/progress indicators, premium/trial state, and other feature-specific state. These dynamic fields need individual ownership and semantics documented before schema design; they should not be collapsed into one opaque SQL JSON document by default.

### 2.2 Extended learning and activity state

A second local-storage object, `he_plus`, contains or initializes:

- custom vocabulary (`cw`)
- spaced-repetition state (`srs`)
- daily activity log (`log`)
- font and speech preferences (`fs`, `rate`, `voice`)
- theme/reading preferences (`th`, `rt`)
- weekly goal and best score (`wg`, `best`)
- claimed rewards and achievements (`claimed`, `ach`)

The reference also exposes a broad set of learning tools: dictionary, spaced-repetition cards, spelling, speed challenge, irregular verbs, grammar, phrases, speaking practice, daily challenges, achievements, statistics, custom words, favorites, mistakes, alphabet, numbers, placement test, and review settings.

### 2.3 Account and identity behavior

The reference contains sign-in, sign-up, guest continuation, password recovery, recovery-code handling, sign-out, password change, account deletion, and backup/restore flows. It maintains local account/session snapshots and isolates local learner data by account.

Database implications:
- Supabase Auth is the authority for identity, email confirmation, password credentials, and sessions.
- `profiles` should contain application profile fields only; never store passwords, password hashes, or recovery secrets there.
- Account deletion must be implemented through a trusted server-side flow and must account for dependent user data and storage objects.
- Guest state needs a local persistence model and a deliberate guest-to-account migration/merge policy. A guest is not an authenticated Supabase row until linked to an account.

### 2.4 Other product areas evidenced by v51

The reference includes the following product domains:
- Main course and lessons, lesson sessions, exercise checking, completion and scores.
- Stories, reading state, reading history, story favorites and short quizzes.
- Dialogues and immersion scenarios, dialogue progress/favorites and conversation practice.
- Vocabulary, learned words, favorites, custom words, mistakes and spaced repetition.
- Speaking/listening/pronunciation tools and AI tutor/personalized learning surfaces.
- Profile, statistics, mastery, achievements, badges, daily/weekly goals and activity.
- XP, coins, streaks, daily chest/rewards, inventory/boosters and shop-owned items.
- Premium/trial presentation and usage/entitlement state.
- Notifications and user preferences/settings.
- Backup and restore of learner progress.

Not every screen in the reference proves that a corresponding cloud service is already implemented. Each item must be classified as local-only, user-owned cloud data, public catalog/content, or derived display data.

## 3. Evidence from current repository

### 3.1 Current feature implementation (observed)

The current source tree includes:
- Authentication: `AuthProvider.tsx` and `AuthPage.tsx`, using Supabase Auth for sign-in, sign-up, sign-out, password reset and password update.
- Learning: content-driven lesson browser/player and a lesson engine that calculates exercise correctness and percentage scores.
- Profile: a profile/settings implementation.
- AI: tutor UI/service and a Supabase Edge Function.
- Speaking: speech-practice panel and platform speech adapters.
- Audio: web/native audio adapters.
- Workspace: a feature workspace used for feature routes that are not yet individually rebuilt.
- Content: schemas, validation, manifest loader/registry and JSON content packs for units, lessons, vocabulary, stories and dialogues.

The architecture document explicitly says the full v51 feature set has not yet been rebuilt. Route presence or a workspace placeholder must not be treated as proof that a feature's complete workflow or persistence is implemented.

### 3.2 Existing Supabase foundation (observed)

Two migrations currently exist:

**`202612280001_initial_user_data.sql`**
- `profiles`: auth user ID, display name and timestamps.
- `lesson_progress`: user ID, lesson ID, percentage, completed timestamp and updated timestamp.
- `user_preferences`: user ID plus a JSONB preferences object.
- `vocabulary_favorites`: user ID, word ID and creation timestamp.
- Updated-at triggers and new-auth-user profile creation trigger.
- RLS policies scoped to the authenticated user's own rows.

**`202612280002_ai_usage_limits.sql`**
- `ai_usage_events`: user ID and creation timestamp.
- Daily quota RPC `consume_ai_request`, intended for service-role invocation by the AI Edge Function.
- RLS enabled and direct client access revoked.

Existing client/service code:
- Supabase client is created lazily and only when public URL and anon key are configured.
- `syncLessonProgress` merges local and remote lesson records and upserts them.
- The AI Edge Function authenticates the caller and consumes a daily request quota before calling the provider.
- The delete-account Edge Function uses the admin API after validating the caller's token.

Important gaps and cautions:
- Existing migrations are repository files; they do not prove a live Supabase project exists or that migrations have been applied.
- Current lesson progress stores one percentage and timestamp per lesson. It does not yet model individual attempts, per-exercise answers, score history, time spent, or detailed mastery.
- Current sync chooses the later `completedAt` record. This is not a complete conflict-resolution strategy for all domains.
- `user_preferences` is currently a flexible JSONB bucket; its fields and validation/versioning need to be specified.
- There is no observed relational implementation yet for the full economy/shop, achievements, streaks, notifications, subscriptions, review schedule, or user-owned content history.
- The current auth UI and profile UI must be checked for end-to-end integration with profile and learner-data synchronization; the presence of auth code alone does not establish that integration.

## 4. Preliminary domain map (not final table design)

| Domain | Candidate durable concepts | Likely source of truth |
|---|---|---|
| Identity/profile | Auth user, profile, profile metadata | Supabase Auth + `profiles` |
| Preferences | Language, theme, audio/reading/accessibility settings | Local first, synced account preferences |
| Content catalog | Units, lessons, stories, dialogues, vocabulary, exercises, ordering, content version | Versioned JSON/remote content manifest |
| Learning progress | Lesson completion, current progress, attempts, score summaries, activity time | Local-first; cloud sync for signed-in users |
| Exercise history | Attempt/session, responses, correctness, score, duration | Only persist detail required by product/analytics; avoid unnecessary answer telemetry |
| Vocabulary | Favorites, learned/mastered state, custom words, mistakes | Local-first user data; catalog remains content |
| Review/SRS | Per-item review state, due date, interval/ease or equivalent scheduling fields, review events | Local-first with cloud sync |
| Goals/activity/streak | Daily goal, daily aggregates, active days, streak history | User-owned progress data; derive display summaries where safe |
| Rewards/economy | XP ledger, coin ledger/balance, reward claims, daily chest claim, inventory | Server-authoritative for valuable balances/rewards; local optimistic display only |
| Achievements | Achievement catalog/rules, user achievement unlocks and timestamps | Catalog/content + user unlock records |
| Shop | Product catalog, price/currency, availability, owned items, equipped item, purchase/transaction record | Catalog separate; ownership/transactions server-authoritative |
| Notifications | Notification preferences, delivery records/read state if in-app inbox exists | Preferences + user-owned notification records |
| Premium/subscription | Product/plan catalog, entitlement, subscription status, provider transaction references | Trusted payment provider/server validation; never client-authoritative |
| AI | Usage events/quota, request metadata needed for support, entitlement limits | Edge Function/server-side |
| Backup/migration | Export format/version and guest-to-account migration markers | Client workflow plus carefully scoped server data |

Candidate concepts above are deliberately not named as final SQL tables. Some may be represented by existing tables, some by event/ledger patterns, and some should remain derived or local.

## 5. Key decisions required before schema

1. **Guest-to-account merge:** define how guest progress, favorites, custom vocabulary, review state and rewards transfer when a guest signs up or signs in. Prevent duplicate rewards and conflicting progress.
2. **Progress semantics:** distinguish in-progress, completed, passed, best score, latest score, attempt count and time spent. Decide what v51 actually needs to show.
3. **Economy integrity:** XP/coin grants, purchases, reward claims and inventory changes must be idempotent and protected against client tampering. Prefer append-only ledger records with server-controlled balance updates for currency.
4. **Shop semantics:** separate the catalog from user ownership and purchase history. Decide whether free unlocks, earned unlocks and paid purchases are distinct.
5. **Achievement rules:** define stable achievement IDs and whether unlocks are recomputed or recorded as immutable user events.
6. **Streak rules:** define timezone, day boundary, grace/shield behavior, and how streaks are repaired after offline periods.
7. **Review algorithm:** document exact SRS inputs/outputs and whether review history is required to reproduce the schedule on another device.
8. **Subscription authority:** identify payment platform(s), webhook verification and entitlement refresh policy before creating subscription tables.
9. **Notifications:** determine whether notifications are only device-local reminders or include a server-backed inbox and push delivery.
10. **Privacy/retention:** decide which exercise, AI and activity events are truly necessary; minimize stored personal data and define deletion behavior.
11. **Content IDs/versioning:** ensure IDs are stable across JSON releases and define behavior when content is renamed, retired or revised.
12. **Conflict resolution:** replace the single timestamp-wins assumption with domain-specific merge rules where needed.

## 6. Data classification rules

### Keep in versioned content files
- Public course structure and content.
- Lesson instructions and exercises.
- Story/dialogue scripts and translations.
- Vocabulary catalog and grammar reference content.
- Achievement definitions and shop catalog definitions, unless editorial/admin workflows later require database-managed catalogs.

### Store as user-owned data
- Profile fields.
- Progress and scores that must follow the user across devices.
- Favorites, learned/custom vocabulary and review state.
- User preferences and goals.
- Achievement unlocks, inventory and reward claims.
- Purchase/entitlement references and user notification state where applicable.

### Keep ephemeral or local unless a requirement says otherwise
- Current tab/sheet, temporary exercise selection, animation state and unsent draft.
- Audio playback position where not required to sync.
- Guest progress before account linking.
- Cached content and transient offline queues (with explicit versioning and retry rules).

### Protect on the server
- Authentication credentials and sessions (Supabase Auth).
- Payment verification and subscription entitlements.
- Coin/paid-item purchase grants and other valuable rewards.
- AI provider secrets and quota enforcement.
- Account deletion and privileged administrative operations.

## 7. Next audit work

The next pass should inspect feature-level implementation and v51 behavior side by side, then produce a traceability matrix with one row per user workflow:

- v51 screen/action
- v51 state fields and persistence key
- current React component/service
- implemented / partial / placeholder / not implemented
- local persistence behavior
- required cloud behavior
- candidate entity/relationship
- validation and security rule
- unresolved product decision

Only after that matrix is reviewed should the team write the complete relational model and new migration files. No live migration should be applied as part of this audit.

## 8. Acceptance criteria for this audit phase

- [x] Record repository baseline and current Supabase migrations.
- [x] Inspect the v51 reference's primary and extended local state.
- [x] Identify implemented feature modules and existing service boundaries.
- [x] Separate content catalog data from user-owned progress.
- [x] Record known gaps and unresolved domain rules.
- [ ] Complete screen/action-level v51-to-React traceability.
- [ ] Review domain decisions with product owner.
- [ ] Produce reviewed ERD and migration plan.


## 9. Evolving reference coverage and next evidence source

This audit is not bounded by v51. The currently inspected v51 HTML is a baseline snapshot used to discover existing product behavior and legacy data. Newer developed HTML versions supplied by the product owner must be added as separate evidence sources, compared for changed/new/removed workflows, and used to revise the requirements before the ERD is approved. The current React repository remains the implementation under audit; neither an older HTML snapshot nor a newer prototype is automatically proof of shipped behavior.
