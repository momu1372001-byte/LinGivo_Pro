# Section 1 — Database schema completeness review

Date: 2027-01-01  
Repository: `momu1372001-byte/LinGivo_Pro`  
Branch: `database/implementation-free-plan`  
Review scope: uploaded `important(2).zip`, its `Lingivo-v51.html` reference, current React source and all migrations on this branch.  
Safety: review/documentation only. No hosted Supabase changes, no data writes, no migration deployment and no merge to `main`.

## Executive result

The current branch has a broad learner-data foundation. The migration set contains 27 public application tables when the original identity/progress and AI tables are counted with the learner-domain, activity, guest-import and content-sync additions. The design covers the majority of durable learner domains found in v51.

However, Section 1 cannot be marked as an unconditional “100% complete” schema sign-off yet. The review found **documentation-to-SQL contract drift** in important existing tables. This must be resolved before relying on the ERD as the physical schema contract. It is not appropriate to add duplicate columns or tables merely to make SQL match a document without first deciding which contract the application should use.

No new table is recommended solely for profile preferences, audio/reading settings, achievements, or daily tasks at this point: existing JSONB preferences and domain tables can represent those needs. The daily challenge mapping requires a documented server-side event/reward contract in Section 2.

## 1. Coverage matrix

| v51 / application domain | Existing database representation | Section 1 finding |
|---|---|---|
| Authenticated identity and profile name | Supabase Auth + `profiles` | Covered. Profile avatar/theme are not separate physical profile columns in the current migration. |
| Language, learning and display preferences | `user_preferences.preferences` JSONB, plus `ui_locale` and `time_zone` | Covered as a flexible preferences document. The ERD currently describes more normalized columns than SQL creates; see contract drift below. |
| Lesson/unit/course progress and stars | `lesson_progress`, `lesson_node_progress` | Covered at the domain level. The original `lesson_progress` physical shape is older than the ERD contract. |
| Lesson attempts, score and duration | `lesson_attempts` | Table exists. Verify the question-count constraint and server validation against actual lesson engine behavior. |
| Learned words and vocabulary favorites | `vocabulary_learning_state`, `vocabulary_favorites` | Covered. |
| Custom vocabulary | `user_custom_vocabulary` | Covered, with account ownership and stable word key. |
| Spaced repetition | `vocabulary_review_state`, `vocabulary_review_events` | Covered, including versioned algorithm state and idempotent review operations. |
| Stories, reading completion and position | `user_story_progress`, `user_content_favorites` | Schema covered. Current app sync still needs to preserve real reading position; that is an integration issue, not a missing table. |
| Dialogues, scores and favorites | `user_dialogue_progress`, `user_content_favorites` | Covered. Transcript persistence is intentionally excluded. |
| Activity days, study time and streak | `user_activity_days`, `user_streak_state` | Schema covered. End-to-end activity recording remains a backend integration gate. |
| XP and coin balances/history | `xp_ledger`, `coin_ledger` | Ledger foundation covered. Trusted server issuance is still required. |
| Inventory, unlocks and rewards/chests | `user_inventory`, `user_unlocks`, `reward_claims` | General reward/economy primitives exist. Exact v51 chest and mystery-box claim rules need mapping to server operations in Section 2. |
| Achievements | `user_achievements` | Covered. Definitions remain versioned application content. |
| Daily tasks / v51 daily challenge | `daily_task_progress`, `reward_claims` | Representable without a new table. The v51 `hx_dq` state includes date, starting progress/XP baselines and three claim flags; server-derived progress and claims must be defined and tested in Section 2. |
| Premium / entitlements | `user_entitlements` | Covered as a server-authoritative entitlement record. No payment provider is assumed. |
| AI quota | `ai_usage_events` and service-role quota RPC | Basic quota table exists. Its physical columns differ from the current ERD description; reconcile below. |
| Guest-to-account migration | `account_import_batches`, `account_import_items`, `user_operation_receipts` | Covered for resumable/idempotent import. Keep the documented exclusion of untrusted local currency, XP, streak and entitlement claims. |
| Notifications inbox | No notification table | Not currently a schema blocker: the current profile UI displays an empty “no new notifications” placeholder, not a persisted inbox. If a real in-app inbox or server-generated notification history is introduced, add a dedicated table in a later additive migration. |
| AI conversation transcript, microphone recordings and uploaded media | Deliberately not persisted | Correctly excluded pending a separate privacy, retention and product decision. |

## 2. Confirmed contract drift between ERD and SQL

These are concrete differences observed by comparing the committed migration files with `docs/database/lingivo-erd-and-data-contracts.md`.

### A. `profiles`

- Physical migration: `id`, `display_name`, `created_at`, `updated_at`.
- ERD additionally documents `avatar_id`.
- No migration currently creates `avatar_id`. Do not assume it exists in Supabase.
- Current avatar/theme state can remain in the preferences/state payload for now. Add a dedicated column only if the app contract and query requirements justify it.

### B. `user_preferences`

- Physical migration: `user_id`, `preferences jsonb`, `updated_at`; a later migration adds `time_zone` and `ui_locale`.
- ERD documents separate fields such as `learning_locale`, `daily_goal_minutes`, `font_scale`, `playback_rate`, `volume`, `show_translations`, `reduce_motion`, `muted` and `extra_preferences`.
- Those additional columns are not created by the current migrations. The current physical contract is a JSONB preferences object plus locale/timezone columns.
- Decision required: either retain JSONB as the deliberate flexible preference contract and correct the ERD, or design a separate additive normalization migration after confirming the React read/write contract. Do not create both representations without a defined source of truth.

### C. `lesson_progress`

- Physical original migration: composite key `(user_id, lesson_id)`, `percentage`, `completed_at`, `updated_at`.
- ERD documents a newer shape with `content_revision`, `status`, `best_score`, `completion_count`, `first_started_at` and `last_activity_at`, and a composite key including `content_revision`.
- The current branch does not add those columns to the original table. Separate `lesson_attempts` and `lesson_node_progress` tables do exist, but they do not make the documented `lesson_progress` columns appear.
- This is a real schema-contract mismatch. Preserve compatibility with the existing application service while deciding whether to evolve `lesson_progress` additively or revise the ERD and keep the legacy aggregate table as-is.

### D. `ai_usage_events`

- Physical original migration creates `id bigint identity`, `user_id` and `created_at`, with a user/time index.
- ERD describes `operation`, `request_id` and `units`, plus request-level uniqueness. These fields are not created by the current AI migrations.
- The timezone-aware quota RPC can count the existing event rows without these extra fields. If request-level deduplication or multiple quota units are required, add and test them explicitly; otherwise correct the ERD to the current minimal event contract.

### E. `lesson_attempts.question_count`

- Physical table currently defaults `question_count` to zero and checks it is non-negative, while the ERD says an attempt must have a positive question count.
- Confirm whether zero-question attempts are valid for any lesson/diagnostic flow. If not, tighten this through a reviewed additive migration after checking existing data and call sites.

## 3. v51 state mapping notes

- `he1` and `he_plus` are composite legacy documents, not single database rows. The import should preserve supported learner facts and unknown/unmapped fields in the local backup/recovery source; do not blindly map every legacy property into a new column.
- The legacy `hx_dq` daily-challenge object is a daily snapshot: day, initial lesson/XP values and three claim flags. The database's `daily_task_progress` plus reward-claim primitives are a reasonable relational target, provided task progress is derived from trusted server events and the claim operation is idempotent.
- `hx_lang` is the selected UI language; `user_preferences.ui_locale` is the cloud counterpart.
- Legacy review/audio preferences and weekly goal can live in the JSONB preferences document until a stable, explicitly versioned preference contract requires dedicated columns.
- Legacy AI local keys and local trial markers must not be treated as proof of server-side quota or premium entitlement.
- Static lesson/story/dialogue/vocabulary content remains versioned application JSON/content assets; it should not be duplicated as user-owned database rows.

## 4. Index, constraints and RLS review boundary

The migration set defines primary keys, foreign keys, uniqueness/idempotency constraints and checks across the learner domains. The database CI previously recorded for the current branch has completed clean local reset, type generation/check and pgTAP successfully. That is useful schema evidence, but it does not prove every real application scenario.

For this section, retain these specific follow-up checks:
1. Compare every ERD-declared index/constraint with the actual migration DDL and generated `database.types.ts`; update the ERD wherever the physical schema is intentionally different.
2. Verify that every table has RLS enabled and only the intended grants/policies, including function execute grants.
3. Verify content revision semantics and stable IDs for lesson, node, word, story, dialogue and achievement records.
4. Verify that the legacy daily challenge and chest/mystery-box rules map to server-owned, idempotent operations.
5. Keep notifications as a documented future schema addition unless the product scope changes to require a persistent inbox.

## 5. Section 1 disposition

**Schema coverage:** broad and mostly represented by existing tables.  
**Confirmed missing table:** none proven necessary for the current persisted feature set.  
**Confirmed defects:** ERD-to-SQL contract drift for `profiles`, `user_preferences`, `lesson_progress`, and `ai_usage_events`; `lesson_attempts.question_count` contract needs a decision.  
**New SQL migration in this review:** none. Creating columns/tables before resolving the contract drift could introduce duplicate sources of truth or break backward compatibility.  
**Production:** unchanged.  
**Main:** unchanged.  
**Next section after this review is accepted:** Section 2 — trusted backend operations for activity/streak, lesson completion, rewards/economy, daily challenges and AI quota.

This report is a schema-review record, not a production-readiness or live-Supabase sign-off.
