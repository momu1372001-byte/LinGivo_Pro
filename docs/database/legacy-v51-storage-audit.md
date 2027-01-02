# Lingivo v51 storage audit and database compatibility map

Date: 2027-01-01  
Scope: authoritative uploaded `Lingivo-v51(4).html`, current React source on `database/implementation-free-plan`, and read-only Supabase project inspection.

## Safety boundary

- The hosted Supabase project is treated as production.
- No hosted DDL, data writes, migration application, Edge Function deployment, auth setting changes, or destructive operations are authorized by this audit.
- Existing local-storage data and working application flows are preserved. Any future migration must be additive and backward-compatible first; legacy keys are not removed as part of database rollout.
- Guest data and authenticated-user data must remain isolated. No guest state may be silently assigned to a signed-in user.
- No raw AI conversation transcript or microphone recording is persisted unless a separate product/privacy decision explicitly requires it.

## Verified hosted baseline (read-only)

Project `lsrmaunljwwgjsnawjjw` is `ACTIVE_HEALTHY`, PostgreSQL 17.12, region `eu-west-1`. The hosted project currently reports:
- zero tables in `public`;
- zero applied migrations;
- zero deployed Edge Functions.

This is distinct from the repository: two SQL migration files exist but are not recorded as applied in the hosted project. Therefore, repository SQL is not evidence of a live schema.

## Authoritative v51 storage model

The reference HTML uses two primary JSON state documents:

### `he1` — core learner state

Default fields observed in the source include:
`xp`, `coins`, `streak`, `last`, `sec`, `p`, `fav`, `learned`, `read`, `dlg`, `favD`, `name`, `goal`, `inv`, `av`, `th`, `own`, `days`, and `chest`.

Further fields read/written by the source include (not necessarily all independently durable): `today`, `td`, `stars`, `dm`, `imd`, `dl`, `bd`, `chp`, `lr`, `rvlog`, `rv`, `rvs`, `mw`, `iml`, `pl`, `fw`, `mx`, `cs`, `pz`, `sw`, `cn`, `ut`, `lp`, `cc`, `wd`, `ps`, `pru`, `bst`, `tu`, `x2cl`, and `mbd`. Their exact semantics and lifecycle must be traced before assigning columns or tables. Preserve unknown fields during any legacy import/export.

The core document contains several distinct domains:
- learner identity/profile and daily goal;
- course position, lesson/unit stars and progress;
- learned vocabulary and favorites;
- story reading/favorites;
- dialogue completion, ratings and favorites;
- XP, coins, streak, daily activity, time studied;
- inventory, owned cosmetics, equipped avatar/theme;
- daily chest / reward and mystery-box progress;
- review/activity signals.

### `he_plus` — extended learning state

The initial shape observed is:
`cw`, `srs`, `log`, `fs`, `rate`, `voice`, `th`, `rt`, `wg`, `best`, `claimed`, and `ach`.

Observed uses confirm:
- custom vocabulary entries (`cw`);
- spaced repetition card state (`srs`);
- per-day XP/minutes/cards activity log (`log`);
- review/quiz preferences such as font size, playback rate, voice and theme;
- daily challenge claims (`claimed`);
- achievements (`ach`);
- best results / placement and other review metrics.

The source also uses `hx_trial_used` for a trial marker. It is not sufficient to treat this local marker as authoritative premium entitlement.

### Account isolation and onboarding keys

The source contains a local account wrapper with:
- `hx_a`: local account index;
- `hx_s`: active local session (sessionStorage/localStorage fallback);
- `hx_own`: current local data owner;
- `hx_d_<owner>`: per-local-account snapshot;
- `hx_mig`: one-time legacy migration marker;
- `hx_v`: pending auth screen route;
- `hx_lang`, `hx_lang_ok`: UI language and completion marker;
- `hx_intro`, `hx_intro_d`, `hx_intro_data`: onboarding state/data;
- `hx_trial_used`: local trial marker;
- `hxai_s_<owner>`, `hxai_last_<owner>`, `hxai_level_<owner>`: AI-related per-owner local keys.

The local account wrapper snapshots `he1` and `he_plus` into owner-scoped records. This is an important migration boundary: importing only `he1` would omit extended learning state, and importing unscoped values into every signed-in account would violate isolation.

No IndexedDB usage was found in the reference HTML scan. This is a scan result, not a guarantee about browser extensions or other app layers.

## Current React implementation: verified persistence

The React app has moved to scoped local-storage keys:
- `lingivo.learner-state.v2.<scope>`;
- `lingivo.profile.v2.<scope>`;
- `lingivo.activity-log.v1.<scope>`;
- `lingivo.preferences.v1.<scope>`;
- `lingivo.vocabulary-favorites.v2.<scope>`;
- `lingivo.vocabulary-review.v2.<scope>`.

`scope` is either `guest` or `user.<encoded user id>`. Legacy unscoped fallbacks are explicitly guest-only in `learnerStorage.ts`.

Verified database integration is currently narrow:
- `lesson_progress` is read/upserted for authenticated users by `src/services/supabase/learningData.ts`;
- AppShell merges local and remote lesson progress, choosing the later `completedAt`;
- the other current learner domains inspected (profile, vocabulary favorites, story state, preferences, review state) still use local storage;
- current AI tutor page keeps chat messages in component state for the active page session; the standalone v51 HTML has separate owner-scoped AI-related keys. These are different implementations and must not be conflated.

## Existing repository migrations: disposition

1. `202612280001_initial_user_data.sql` creates `profiles`, `lesson_progress`, `user_preferences`, and `vocabulary_favorites`, plus timestamp/auth triggers and owner RLS policies.
2. `202612280002_ai_usage_limits.sql` creates `ai_usage_events` and service-role-only `consume_ai_request`.

They are preserved as existing work. They are not yet confirmed by local database execution, automated RLS tests, or hosted migration history. Before adoption, review:
- grants and RLS behavior per operation, including whether profile self-insert is needed alongside auth trigger;
- timestamp semantics and monotonic lesson-progress merge behavior;
- daily AI quota timezone semantics and entitlement/plan source;
- function execute grants and service-role-only call path;
- idempotent import of guest/local data.

Do not edit these files in place merely to retrofit new behavior. Prefer a forward, additive migration after local validation. If an existing migration is proven invalid before first application, record the reason and replace only through a reviewed branch change.

## Data-contract direction (not yet approved schema)

The following domain boundaries are evidenced and should be mapped to relational contracts:
1. profile + preferences + onboarding;
2. lesson/unit progress, attempts/results and stars;
3. vocabulary favorites, learned state, custom vocabulary and SRS state/review events;
4. stories and dialogue progress/favorites/ratings;
5. activity days, study time and streak;
6. XP/coin ledger, inventory, owned/equipped cosmetics, reward claims, daily/mystery chests;
7. achievements and daily challenge progress/claims;
8. AI usage/quota and account-scoped AI metadata only where required.

Do not turn every field into a column automatically. Stable relational facts and transactional ledgers should be normalized; flexible display preferences may remain JSONB; opaque legacy fields must be preserved during import until their semantics are established.

## Required implementation gates

1. Finish source tracing for every persisted field and identify transient-only fields.
2. Finalize stable content IDs and revision semantics for lessons, words, stories and dialogues.
3. Define idempotent guest-to-account import, conflict rules, retries and receipt retention.
4. Define authoritative reward/XP/coin mutation paths so clients cannot mint currency or claim rewards twice.
5. Define timezone-aware activity and AI quota boundaries.
6. Build additive migrations and pgTAP RLS/constraint/idempotency tests in isolated local Supabase.
7. Verify the app against the local schema and add domain repositories without removing local fallback.
8. Only after all gates pass, request explicit approval before applying any migration to the hosted project.

## Current status

This file records verified source observations and gaps. It is not a claim that the database is complete or that any schema has been applied. The hosted project remains unchanged.
