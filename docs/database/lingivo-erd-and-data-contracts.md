# Lingivo ERD and data contracts — v1 implementation contract

**Status:** implementation contract reconciled with the locally verified migrations; hosted production remains unchanged.
**Date:** 2027-01-01
**Target:** PostgreSQL 17 / Supabase Auth.
**Safety:** this document does not apply SQL, mutate production data, deploy functions, or authorize a production rollout.

## 1. Design decisions and boundaries

1. `auth.users.id` is the only authenticated account identity. Every cloud learner row is owned by this UUID. Guest identity remains local until an explicit, idempotent import is completed.
2. Static lesson/story/dialogue/vocabulary content remains versioned application content for this iteration. The database stores stable content IDs and content revision identifiers; it does not duplicate the entire HTML reference as rows.
3. All event timestamps are `timestamptz` stored in UTC. User-local day boundaries are derived using an explicitly stored IANA timezone in `user_preferences.time_zone`. Do not use the database session timezone to decide daily quotas, streaks or quests.
4. Append-only facts (attempts, review events, activity events, XP/coin ledger, reward claims) are distinct from mutable projections (current progress, SRS schedule, inventory quantity).
5. Client-writable data is limited to the authenticated user's own profile/preferences/favorites and learner progress facts that are safe to accept from the client. Economy, entitlements, AI quota and reward issuance are server-authoritative.
6. Do not persist AI prompts, transcripts, roleplay conversations, microphone recordings or uploaded media by default. Those require an explicit product privacy/retention decision and are outside this initial schema.
7. Never trust a browser-provided `user_id` for ownership. Derive it from the verified JWT inside policies or server-side functions.
8. The proposed design uses UUID primary keys for independently addressable rows, natural composite keys where they express one state per learner/content item, and unique idempotency keys for retry-safe operations.

## 2. ERD

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : owns
  AUTH_USERS ||--|| USER_PREFERENCES : configures
  AUTH_USERS ||--o{ LESSON_PROGRESS : tracks
  AUTH_USERS ||--o{ LESSON_ATTEMPTS : makes
  AUTH_USERS ||--o{ LESSON_NODE_PROGRESS : masters
  AUTH_USERS ||--o{ VOCABULARY_FAVORITES : saves
  AUTH_USERS ||--o{ VOCABULARY_LEARNING_STATE : learns
  AUTH_USERS ||--o{ VOCABULARY_REVIEW_STATE : schedules
  AUTH_USERS ||--o{ VOCABULARY_REVIEW_EVENTS : reviews
  AUTH_USERS ||--o{ USER_ACTIVITY_DAYS : records
  AUTH_USERS ||--|| USER_STREAK_STATE : tracks
  AUTH_USERS ||--o{ XP_LEDGER : earns
  AUTH_USERS ||--o{ COIN_LEDGER : earns
  AUTH_USERS ||--o{ USER_INVENTORY : owns
  AUTH_USERS ||--o{ REWARD_CLAIMS : claims
  AUTH_USERS ||--o{ USER_UNLOCKS : unlocks
  AUTH_USERS ||--o{ USER_STORY_PROGRESS : reads
  AUTH_USERS ||--o{ USER_DIALOGUE_PROGRESS : completes
  AUTH_USERS ||--o{ USER_ACHIEVEMENTS : unlocks
  AUTH_USERS ||--o{ DAILY_TASK_PROGRESS : completes
  AUTH_USERS ||--o{ AI_USAGE_EVENTS : consumes
  AUTH_USERS ||--o{ USER_ENTITLEMENTS : receives
  AUTH_USERS ||--o{ ACCOUNT_IMPORT_BATCHES : imports
  AUTH_USERS ||--o{ ACCOUNT_IMPORT_ITEMS : imports
  AUTH_USERS ||--o{ USER_OPERATION_RECEIPTS : deduplicates
  ACCOUNT_IMPORT_BATCHES ||--o{ ACCOUNT_IMPORT_ITEMS : contains
```

`AUTH_USERS` represents Supabase-managed `auth.users`; it is not a table to recreate in `public`.

## 3. Physical table contracts

Types below are PostgreSQL types. Unless stated otherwise, tables have `created_at timestamptz not null default now()`; mutable tables also have `updated_at timestamptz not null default now()`. All user-owned tables carry an owner UUID FK to `auth.users(id) on delete cascade`, except immutable server-owned catalog data which is deliberately not introduced here.

### 3.1 Identity and preferences

#### `profiles`
- `id uuid primary key references auth.users(id) on delete cascade`
- `display_name text not null default '' check (char_length(display_name) <= 80)`
- `avatar_id text null` — stable application asset ID, not arbitrary URL.
- `created_at`, `updated_at` — timestamptz.
- RLS: authenticated user can select/update own row; profile provisioning trigger inserts from signup metadata only as a display hint. No client-controlled role/entitlement fields.
- Index: PK only.
- Writes: own profile fields may be updated by authenticated client; server trigger provisions row.

#### `user_preferences`
- `user_id uuid primary key references auth.users(id) on delete cascade`
- `ui_locale text not null default 'en' check (ui_locale in ('ar','en','fr','es','tr'))`
- `learning_locale text null`; `time_zone text not null default 'UTC'` (validate as an IANA timezone in application/server boundary).
- `daily_goal_minutes smallint not null default 15 check (daily_goal_minutes between 1 and 600)`
- `font_scale numeric(3,2) not null default 1 check (font_scale between 0.75 and 1.75)`
- `playback_rate numeric(3,2) not null default 1 check (playback_rate between 0.5 and 2.0)`
- `volume numeric(3,2) not null default 1 check (volume between 0 and 1)`
- `show_translations boolean not null default true`, `reduce_motion boolean not null default false`, `muted boolean not null default false`
- `extra_preferences jsonb not null default '{}'::jsonb check (jsonb_typeof(extra_preferences)='object')`
- `updated_at timestamptz not null default now()`
- RLS: own select/insert/update; no delete required (upsert defaults).
- Index: PK only.
- Writes: authenticated owner. Unknown preference keys must be schema-validated; secrets and authorization claims are prohibited.

### 3.2 Learning progress and attempts

#### `lesson_progress`
- `user_id uuid not null references auth.users(id) on delete cascade`
- `lesson_id text not null`, `content_revision text not null`
- `status text not null default 'in_progress' check (status in ('not_started','in_progress','completed') )`
- `best_score numeric(5,2) null check (best_score between 0 and 100)`
- `completion_count integer not null default 0 check (completion_count >= 0)`
- `first_started_at timestamptz null`, `completed_at timestamptz null`, `last_activity_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`
- PK: `(user_id, lesson_id, content_revision)`. Prevents a new content revision from overwriting prior revision progress.
- Index: `(user_id, last_activity_at desc)`.
- RLS: owner select/insert/update. No client delete except explicit account reset/deletion path.
- Writes: client may update progress summary after validation; attempts are inserted separately. Completion rewards must not be issued by this table's upsert.

#### `lesson_attempts`
- `id uuid primary key default gen_random_uuid()`, `user_id uuid not null`, `lesson_id text not null`, `content_revision text not null`
- `attempt_no integer not null check (attempt_no > 0)`, `score numeric(5,2) not null check (score between 0 and 100)`
- `correct_count integer not null default 0 check (correct_count >= 0)`, `question_count integer not null check (question_count > 0 and correct_count <= question_count)`
- `duration_seconds integer null check (duration_seconds >= 0)`, `started_at timestamptz not null`, `finished_at timestamptz not null`
- `client_operation_id uuid not null`, `created_at timestamptz not null default now()`
- Unique: `(user_id, client_operation_id)`; index `(user_id, lesson_id, finished_at desc)`.
- RLS: owner select/insert; no update/delete (append-only).
- Writes: authenticated owner inserts validated attempt; server derives any reward from trusted rules, not submitted XP.

#### `lesson_node_progress`
- `user_id uuid not null`, `node_id text not null`, `content_revision text not null`
- `status text not null check (status in ('locked','available','in_progress','completed'))`
- `best_score numeric(5,2) null check (best_score between 0 and 100)`, `stars smallint not null default 0 check (stars between 0 and 3)`
- `completed_at timestamptz null`, `updated_at timestamptz not null default now()`
- PK: `(user_id,node_id,content_revision)`; index `(user_id,status)`.
- RLS: owner select/insert/update. Unlock decisions/reward grants are server-validated; clients cannot grant themselves currency.

### 3.3 Vocabulary and spaced repetition

#### `vocabulary_favorites`
- `user_id uuid not null`, `word_id text not null`, `content_revision text not null`, `created_at timestamptz not null default now()`
- PK: `(user_id,word_id,content_revision)`; index `(user_id,created_at desc)`.
- RLS: owner select/insert/delete.
- Writes: authenticated owner; IDs validated against shipped content registry.

#### `vocabulary_learning_state`
- `user_id uuid not null`, `word_id text not null`, `content_revision text not null`
- `status text not null check (status in ('new','learning','known','mastered'))`
- `first_seen_at timestamptz null`, `last_seen_at timestamptz null`, `correct_count integer not null default 0 check (correct_count >= 0)`, `incorrect_count integer not null default 0 check (incorrect_count >= 0)`, `updated_at timestamptz not null default now()`
- PK: `(user_id,word_id,content_revision)`; index `(user_id,status,last_seen_at desc)`.
- RLS: owner select/insert/update. Learning counters are not economy rewards.

#### `vocabulary_review_state`
- `user_id uuid not null`, `word_id text not null`, `content_revision text not null`
- `algorithm_version text not null`, `repetitions integer not null default 0 check (repetitions >= 0)`
- `interval_days numeric(8,3) not null default 0 check (interval_days >= 0)`
- `ease_factor numeric(8,3) null check (ease_factor is null or ease_factor >= 1.0)` — no artificial upper cap; v51 increases ease by 0.15 on an easy review.
- v51 learning state: `learning_step smallint (0..1)`, `learning_step_minutes smallint (1 or 10)`, `previous_interval_days numeric(8,3)`, `lapse_count integer`, and `learning_active boolean`.
- `next_review_at timestamptz not null`, `last_reviewed_at timestamptz null`, `updated_at timestamptz not null default now()`
- PK: `(user_id,word_id,content_revision)`; index `(user_id,next_review_at)`.
- RLS: owner SELECT only. Schedule writes are revoked from authenticated clients and occur through `apply_vocabulary_review`, which derives the owner from `auth.uid()`, validates grade 0–3 and applies the exact v51 1/10-minute steps and interval rules atomically.

#### `vocabulary_review_events`
- `id uuid primary key default gen_random_uuid()`, `user_id uuid not null`, `word_id text not null`, `content_revision text not null`
- `grade smallint not null`; the trusted v51 RPC accepts grades 0–3 (forgot, hard, good, easy), `reviewed_at timestamptz not null`, `algorithm_version text not null`, `client_operation_id uuid not null`, `created_at timestamptz not null default now()`
- Unique: `(user_id,client_operation_id)`; index `(user_id,word_id,reviewed_at desc)`.
- RLS: owner SELECT only; authenticated direct INSERT/UPDATE are revoked. The RPC writes the event and schedule in one transaction and rejects a reused operation ID with different review data.

### 3.4 Activity and economy

#### `user_activity_days`
- `user_id uuid not null`, `local_date date not null`, `time_zone text not null`
- `active_seconds integer not null default 0 check (active_seconds >= 0)`, `xp_earned integer not null default 0 check (xp_earned >= 0)`, `activity_count integer not null default 0 check (activity_count >= 0)`, `updated_at timestamptz not null default now()`
- PK: `(user_id,local_date)`; index `(user_id,local_date desc)`.
- RLS: owner SELECT only; server-side `record_learning_activity` derives the local date from the stored IANA timezone (invalid/missing zone falls back to UTC) and updates totals idempotently.
- v51 calendar compatibility: `lesson_completed` increments `activity_count`; `review_completed` can advance the streak and totals but does not mark a lesson-day calendar square.

#### `user_streak_state`
- `user_id uuid primary key references auth.users(id) on delete cascade`
- `current_streak integer not null default 0`, `longest_streak integer not null default 0`, `last_active_date date null`, `updated_at timestamptz not null default now()`.
- RLS: owner SELECT only; writes only through the trusted server-side `record_learning_activity` RPC.
- v51 rules: advance at most once per learner-local day; consecutive local days increment; after a gap, consume one owned `shield` inventory item to preserve the current streak, otherwise restart at one.

#### `xp_ledger`
- `id uuid primary key default gen_random_uuid()`, `user_id uuid not null`
- `amount integer not null check (amount <> 0)`, `reason text not null`, `source_type text not null`, `source_id text not null`
- `idempotency_key uuid not null`, `metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata)='object')`, `created_at timestamptz not null default now()`
- Unique: `(user_id,idempotency_key)`; index `(user_id,created_at desc)`.
- RLS: owner select only; no client insert/update/delete. Trusted RPC/Edge Function inserts validated entries.
- Balance is derived from ledger sum or a transactionally maintained projection; no client-authored balance column.

#### `coin_ledger`
- Same structure and rules as `xp_ledger`, with `amount bigint not null check (amount <> 0)`.
- Unique `(user_id,idempotency_key)`; index `(user_id,created_at desc)`.
- RLS: owner select only; writes server-authoritative.

#### `user_inventory`
- `user_id uuid not null`, `item_id text not null`, `quantity integer not null default 0 check (quantity >= 0)`, `updated_at timestamptz not null default now()`
- PK: `(user_id,item_id)`; index `(user_id,updated_at desc)`.
- RLS: owner select only. Quantity changes only inside a transaction that also records the corresponding coin/claim operation.

#### `reward_claims`
- `id uuid primary key default gen_random_uuid()`, `user_id uuid not null`, `reward_type text not null`, `reward_id text not null`
- `claim_period date null`, `idempotency_key uuid not null`, `claimed_at timestamptz not null default now()`, `metadata jsonb not null default '{}'::jsonb`
- Unique: `(user_id,idempotency_key)` plus `(user_id,reward_type,reward_id,claim_period) NULLS NOT DISTINCT` for once-per-period claims.
- RLS: owner select only. Insert only through trusted atomic claim RPC.
- The exact reward catalog and repeatability rules are content/product decisions; never infer them from local flags.

#### `user_unlocks`
- `user_id uuid not null`, `unlock_type text not null`, `unlock_id text not null`, `unlocked_at timestamptz not null default now()`, `source_claim_id uuid null references reward_claims(id)`
- PK: `(user_id,unlock_type,unlock_id)`; index `(user_id,unlocked_at desc)`.
- RLS: owner select only; server-authoritative insert.

### 3.5 Stories, dialogues, achievements and tasks

#### `user_story_progress`
- `user_id uuid not null`, `story_id text not null`, `content_revision text not null`
- `status text not null check (status in ('not_started','in_progress','completed'))`, `last_position integer not null default 0 check (last_position >= 0)`, `completed_at timestamptz null`, `updated_at timestamptz not null default now()`
- PK: `(user_id,story_id,content_revision)`; index `(user_id,updated_at desc)`.
- RLS: owner select/insert/update. Story content itself remains in app assets.

#### `user_dialogue_progress`
- `user_id uuid not null`, `dialogue_id text not null`, `content_revision text not null`
- `status text not null check (status in ('not_started','in_progress','completed'))`, `best_score numeric(5,2) null check (best_score between 0 and 100)`, `completion_count integer not null default 0 check (completion_count >= 0)`, `completed_at timestamptz null`, `updated_at timestamptz not null default now()`
- PK: `(user_id,dialogue_id,content_revision)`; index `(user_id,updated_at desc)`.
- RLS: owner select/insert/update. Conversation transcript content is not stored by this table.

#### `user_achievements`
- `user_id uuid not null`, `achievement_id text not null`, `achievement_revision text not null`, `unlocked_at timestamptz not null default now()`, `metadata jsonb not null default '{}'::jsonb`
- PK: `(user_id,achievement_id,achievement_revision)`; index `(user_id,unlocked_at desc)`.
- RLS: owner select only; trusted evaluator inserts after checking criteria. Achievement definitions stay versioned app content for now.

#### `daily_task_progress`
- `user_id uuid not null`, `task_id text not null`, `task_date date not null`, `time_zone text not null`
- `progress_value numeric(12,3) not null default 0 check (progress_value >= 0)`, `status text not null check (status in ('available','in_progress','completed','claimed','expired'))`, `completed_at timestamptz null`, `claimed_at timestamptz null`, `updated_at timestamptz not null default now()`
- PK: `(user_id,task_id,task_date)`; index `(user_id,task_date,status)`.
- RLS: owner select only; progress/claim transitions through validated server operation. Task definitions remain app content.

### 3.6 AI, entitlement and migration safety

#### `ai_usage_events`
- `id uuid primary key default gen_random_uuid()`, `user_id uuid not null`
- `operation text not null`, `created_at timestamptz not null default now()`, `request_id uuid not null`, `units integer not null default 1 check (units > 0)`
- Unique: `(user_id,request_id)`; index `(user_id,created_at desc)`.
- RLS enabled; revoke all direct access from `anon` and `authenticated`. Only trusted service role/function can insert/read for quota enforcement.
- The implemented `consume_ai_request` RPC uses `user_preferences.time_zone`, computes each local midnight independently (DST-safe), falls back to UTC for invalid/missing IANA zones, and is executable only by `service_role`.

#### `user_entitlements`
- `id uuid primary key default gen_random_uuid()`, `user_id uuid not null`
- `entitlement_key text not null`, `status text not null check (status in ('active','expired','revoked','pending'))`
- `valid_from timestamptz not null`, `valid_until timestamptz null`, `source text not null`, `provider_reference text null`
- `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`
- Unique: `(source,provider_reference)` where provider_reference is not null; index `(user_id,status,valid_until)`.
- RLS: owner select only. Writes only from trusted verified provider webhook/admin path. Local `premiumUntil` or trial flags are never entitlement authority.
- No payment provider is assumed or enabled by this schema.

#### `account_import_batches`
- `id uuid primary key default gen_random_uuid()`, `user_id uuid not null`, `source_kind text not null check (source_kind in ('guest_snapshot','legacy_account_snapshot'))`
- `source_fingerprint text not null`, `schema_version integer not null check (schema_version > 0)`
- `status text not null check (status in ('started','validated','applied','rejected'))`, `started_at timestamptz not null default now()`, `completed_at timestamptz null`, `summary jsonb not null default '{}'::jsonb`
- Unique: `(user_id,source_kind,source_fingerprint)`; index `(user_id,started_at desc)`.
- RLS: owner select only. Client starts via RPC; server validates and applies merge. Do not store password hashes, salts, recovery hashes or local auth registry secrets.

#### `account_import_items`
- `id uuid primary key default gen_random_uuid()`, `batch_id uuid not null references account_import_batches(id) on delete cascade`, `user_id uuid not null`
- `domain text not null`, `source_key text not null`, `outcome text not null check (outcome in ('inserted','merged','skipped','rejected'))`, `reason_code text null`, `created_at timestamptz not null default now()`
- Unique: `(batch_id,domain,source_key)`; index `(user_id,batch_id)`.
- RLS: owner select only. Server writes only. Raw snapshot payload is not retained by default; store only the minimal audit result.

#### `user_operation_receipts`
- `user_id uuid not null`, `operation_id uuid not null`, `operation_type text not null`, `result jsonb not null`, `created_at timestamptz not null default now()`
- PK: `(user_id,operation_id)`; index `(user_id,created_at desc)`.
- RLS: owner select only; insert/read for idempotency is restricted to trusted RPCs. Retention/cleanup window must be set before deployment.
- Stores the result needed to replay a retry without applying a second reward or mutation; must not store secrets or conversation text.

## 4. Relationship, index and deletion rules

- Every user-owned table FK cascades from `auth.users(id)`; deleting an account removes owned learner rows. Export must happen before deletion if requested.
- Child content keys reference stable IDs and content revisions from the application content registry. Because content is not yet a database catalog, enforce valid IDs in the application/service boundary until a catalog is introduced.
- Add indexes for owner filters and chronological/due-date queries as specified above. Avoid speculative GIN indexes on JSONB; add only after measured query evidence.
- Keep ledgers and event tables append-only. Corrections are compensating entries, never mutation/deletion of historical facts.
- Inventory and progress projections must be changed in the same database transaction as their corresponding event/claim.
- Storage buckets are not included: the audited learner data does not establish a durable user-upload requirement.

## 5. RLS and grants matrix

| Domain/table group | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| profiles, user_preferences | owner | owner | owner | no client delete |
| lesson_progress, lesson_node_progress, story/dialogue progress, vocabulary_learning_state, vocabulary_review_state, daily task progress | owner | owner or validated RPC | owner or validated RPC | no client delete |
| lesson_attempts | owner | owner with validation | denied | denied |
| vocabulary_review_state, vocabulary_review_events | owner | trusted `apply_vocabulary_review` RPC only | trusted RPC only | denied |
| user_streak_state | owner | trusted activity RPC only | trusted activity RPC only | denied |
| vocabulary_favorites | owner | owner | not needed | owner |
| user_activity_days | owner | trusted `record_learning_activity` RPC only | trusted RPC only | denied |
| XP/coin ledgers, inventory, reward claims, unlocks, achievements | owner read-only | trusted RPC only | denied | denied |
| ai_usage_events | no direct client access | service role only | denied | denied |
| user_entitlements | owner read-only | trusted verified provider only | trusted provider only | denied |
| account import and operation receipts | owner read-only | trusted RPC | status transitions only in RPC | retention job only |

Implementation requirements:
- Enable RLS on every table in exposed schemas.
- For owner policies use `TO authenticated` plus `(select auth.uid()) = user_id` (or `id` for profiles).
- UPDATE policies require both `USING` and `WITH CHECK`.
- Revoke default privileges where appropriate, then grant only required operations.
- Do not authorize with `raw_user_meta_data` / user-editable JWT metadata.
- Keep service-role secrets server-side. Do not add them to Vite environment variables.
- Privileged functions must have a fixed safe `search_path`, explicit auth/ownership checks, narrow grants, validated input and idempotency. Do not create broadly callable `SECURITY DEFINER` functions in `public` by default.

## 6. Transaction contracts (required behavior)

### A. Lesson attempt and completion
1. Verify authenticated user from JWT.
2. Validate lesson ID and content revision against supported app content.
3. Insert attempt with caller-generated `client_operation_id`; conflict on same user/operation returns the existing result.
4. Update progress summary in the same transaction using monotonic/defined merge rules; never let an older client timestamp downgrade a completed state.
5. If reward criteria are met, call the trusted reward operation with a distinct idempotency key. Do not trust client-supplied XP/coins.

### B. SRS review
1. Insert append-only review event with operation UUID.
2. If duplicate, return the prior outcome without advancing the schedule twice.
3. Compute next schedule using the named algorithm version.
4. Update review state atomically with event insertion.
5. Preserve algorithm version so future algorithm changes can migrate deterministically.

### C. Reward/economy claim
1. Authenticate and derive user ID server-side.
2. Lock the relevant user/reward scope to serialize competing claims.
3. Validate eligibility and claim period using server-side rules.
4. Insert unique reward claim; duplicate idempotency key returns prior result.
5. Insert XP/coin ledger entries and update inventory/unlocks in the same transaction.
6. Return authoritative balances/receipt. No client direct writes to ledger, claims or inventory.

### D. Activity and streak
1. Validate event source and bounded duration.
2. Derive local date from stored IANA timezone in trusted code.
3. Upsert daily activity totals atomically and idempotently.
4. Apply the v51 streak transition at most once per local day. Consecutive days extend the streak; after a gap consume one owned shield if available, otherwise restart at one. Lesson completion increments the activity calendar count; review completion may update the streak without marking a lesson day.

### E. AI quota
1. Edge Function verifies JWT and derives user ID.
2. Trusted database function computes the user's local-day start/end from the stored timezone.
3. Acquire per-user transaction lock and count accepted usage events in that interval.
4. Insert one request event with unique request ID only if quota remains.
5. Return a structured quota result; do not persist prompts or transcripts in quota table.

### F. Guest-to-account import
1. Keep guest data untouched until the account import has been validated and applied.
2. Normalize and validate a versioned snapshot; exclude all local auth credential material and ephemeral keys.
3. Fingerprint the source and create/reuse one import batch per user/source fingerprint.
4. Merge each domain under explicit rules: progress is monotonic by content revision; favorites are set union; SRS uses a deterministic conflict rule based on latest valid event; preferences use an explicit user choice/last-confirmed value; economy is never imported as an arbitrary balance and requires verified event provenance.
5. Apply all accepted domain changes idempotently and record per-domain outcomes.
6. Mark batch applied only after transaction success. Preserve the guest snapshot until the client verifies the account state.

### G. Account deletion/export
- Export all user-owned relational domains in a versioned archive before deletion when requested.
- Delete/revoke auth sessions as appropriate, then cascade owned rows; include any future Storage objects and external provider records in the deletion workflow.
- Define retention for operational logs/receipts separately; do not silently retain sensitive conversation content.

## 7. Legacy field mapping

| Legacy field/key | Target |
|---|---|
| `he1.name` | `profiles.display_name` |
| `he1.xp` | XP ledger only through verified opening-balance provenance; otherwise do not mint balance |
| `he1.coins` | Coin ledger only through verified opening-balance provenance; never trust raw balance |
| `he1.streak`, `last` | `user_streak_state` after reconciling the local date and shield inventory; `days`, `today`, `td`, `sec` | `user_activity_days` with the v51 distinction between lesson-day calendar marks and review-driven streak updates |
| `he1.p`, `stars` | `lesson_node_progress` after stable node-ID mapping |
| `he1.lp`, `dm`, `cs`, `cc` | lesson/dialogue progress only after field semantics and ID mapping are verified |
| `he1.learned` | `vocabulary_learning_state` after word-ID validation |
| `he1.fav`, `he1.favD`, React favorites key | split by content type; vocabulary favorites to `vocabulary_favorites`; story favorites require separate domain mapping |
| React review key / `he_plus.srs` | `vocabulary_review_state` plus events only where event history exists |
| `he1.read`, `he1.rd2` | `user_story_progress`; preserve distinction until semantics verified |
| `he1.dlg` | `user_dialogue_progress` after shape verification |
| `he1.inv` | `user_inventory` only when supported by verified claim/ledger provenance |
| `he1.own`, `he1.th`, `he1.av` | `user_unlocks` plus equipped selection in validated preferences/profile field |
| `he1.goal`, React dailyGoal | `user_preferences.daily_goal_minutes` after normalizing units/type |
| `he1.sl`, `he1.mute`, `he1.ps`, appearance/settings | typed `user_preferences`; `ps` requires semantic verification |
| `he1.pru`, `he1.tu`, `hx_trial_used` | never authoritative; entitlement requires trusted provider/source evidence |
| `he1.chp`, `hxai_s_*` | not migrated by default; privacy/retention decision required |
| `he_plus.log` | activity only after entry shape/timezone semantics verified |
| `he_plus.cw`, `best`, `claimed`, `ach` | not mapped until writers/readers and semantics are traced |
| `hx_a`, `hx_own`, `hx_s` | no credential/session migration; Supabase Auth owns identity |
| `hx_d_*` | source for validated guest/legacy snapshot import only |
| `hx_intro*`, `hx_lang*`, `hx_imute`, `fxq` | transient/device state or typed locale/sound preference; no blanket migration |

## 8. Product decisions that remain explicit gates

These are not silently guessed by this schema:
- Mapping from legacy SRS records to the v51 state fields, especially when only a current snapshot (not review-event history) exists.
- Historical score and completion timestamps for legacy course-path nodes are unavailable in the browser snapshot; the import preserves only verified completed-node status and recorded stars across all 75 path nodes.
- Provenance rules for importing old XP, coins, inventory and claimed rewards.
- Story favorite storage and meanings of ambiguous legacy fields (`lp`, `ps`, `cw`, `best`, `claimed`, `ach`).
- Guest preference conflict UI and exact merge behavior for non-monotonic state.
- AI quota count/units, plan tiers, retention and provider secrets.
- Premium provider, webhook verification and refund/revocation rules.
- Retention duration for idempotency receipts and operational audit rows.
- Whether any roleplay/chat/transcript data should ever be persisted.

## 9. Acceptance gates for this design

- Every persisted field has an identified writer, reader, owner and lifecycle.
- No table is created solely because a legacy key exists; ambiguous semantics must be resolved before migration.
- Each table has a PK, FK, checks, indexes, RLS and a tested operation matrix.
- Every reward/economy mutation is atomic and idempotent.
- No raw client balance or entitlement is trusted.
- User-local date calculations use an explicit IANA timezone.
- Content IDs are stable and revisioned.
- Guest import is resumable, auditable and non-destructive to the source snapshot.
- All SQL is applied first to an isolated development database, then tested with two users and negative cross-user cases.
- Production rollout requires a backup/restore plan, migration dry run, explicit approval and post-deploy verification.

## 10. References

- Supabase RLS guide: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase pgTAP RLS testing: https://supabase.com/docs/guides/database/postgres/testing-row-level-security
- Supabase advanced pgTAP testing: https://supabase.com/docs/guides/local-development/testing/pgtap-extended
