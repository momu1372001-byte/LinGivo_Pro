# Lingivo database implementation review

Date: 2027-01-01
Working branch: `database/implementation-free-plan`
Stacked draft review: [PR #27](https://github.com/momu1372001-byte/LinGivo_Pro/pull/27)

## Production safety baseline

The hosted Supabase project remains intentionally unchanged. The last read-only inspection recorded:
- Project status: `ACTIVE_HEALTHY`.
- Public application tables: none.
- Applied migrations: none.
- Deployed Edge Functions: none.

All migrations below have been applied and tested only against isolated local Supabase instances. No production DDL/data changes, settings changes, Edge Function deployments, or merge to `main` have occurred. A separate explicit production rollout approval is still required.

## Committed migration set

The implementation branch contains seven migrations, in timestamp order:

1. `202612280001_initial_user_data.sql` — original profiles, lesson progress, preferences, favorites.
2. `202612280002_ai_usage_limits.sql` — original AI usage events and quota RPC baseline.
3. `20270101123918_lingivo_learner_domains_v1.sql` — 19 learner-domain tables, timezone/locale preference fields, owner RLS, restricted economy writes.
4. `20270101132706_lingivo_ai_quota_timezone_v1.sql` — DST-aware learner-local AI quota and v51 SRS state/RPC. Review schedule writes are restricted to the validated RPC; ease factor has no artificial upper cap.
5. `20270101132708_lingivo_economy_reward_rpc_v1.sql` — atomic, idempotent trusted reward issuance for XP, coins, inventory and claims; once-per-period uniqueness is enforced.
6. `20270101132903_lingivo_activity_streak_v51_v1.sql` — activity-day aggregation and v51 streak/shield state, with learner-local date handling.
7. `20270101140000_lingivo_guest_import_v1.sql` — resumable, idempotent guest snapshot import for profile, preferences, lesson progress, legacy lesson-node progress and stars, favorites, story progress, dialogue progress, typed story/dialogue favorites, vocabulary learning state and user-created custom vocabulary. The import also retains a validated legacy PLUS SRS snapshot as a skipped recovery record rather than converting its incompatible schedule into the v51 SRS algorithm. Batch ownership derives from `auth.uid()`; item payloads are validated and replayed safely.

The schema includes 22 additional learner-domain tables beyond the original four identity/progress tables and AI usage table. All exposed user-owned tables have owner RLS policies. Economy, SRS schedule, and streak mutations are not directly writable by browser clients.

## Verified local test evidence

The clean local verification run [#53145048022](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/53145048022) completed successfully:
- Supabase CLI generated the activity migration.
- All six migrations in the earlier set were applied to a clean isolated local database.
- All seven pgTAP test files passed: **141 assertions, zero failures**.
- The suite covers two-user owner isolation, grants/RLS, timezone quota boundaries and invalid-zone fallback, v51 SRS transitions/idempotency, reward atomicity/idempotency, activity-day behavior, and shield-protected streak continuity.
- Local Supabase was stopped after verification.

Separate workflow evidence:
- [SRS/timezone run #53144948087](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/53144948087): 113 assertions passed.
- [Economy run #53144953402](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/53144953402): 109 assertions passed.
- [Activity/streak run #53145048022](https://github.com/momu1372001-byte/LinGivo_Pro/actions/runs/53145048022): full seven-file suite, 141 assertions passed.

The full run is the authoritative combined result because it applied all six migrations in order and ran all seven test files together.

## Application integration status

The database primitives are now present and locally verified, but that does not mean every feature is connected to the React UI:
- Lesson progress has existing remote read/upsert integration in `src/services/supabase/learningData.ts`.
- Typed profile/preferences and vocabulary-favorites services exist, with local fallback/retry handling.
- Guest-to-account import now runs after an authenticated session is established. It imports supported profile, preference, lesson-progress, content, vocabulary and custom-word records, uses a stable SHA-256 fingerprint and chunked idempotent RPC calls, verifies the completed batch and item count, and retains all local guest keys. It reads the original `he1` / `he_plus` keys and the v51 `hx_d_guest` archive, maps all 75 legacy zero-based course-path nodes (three learn/practice/review nodes for each of 25 ordered v51 lesson units) to stable `v51-path-node-00` through `v51-path-node-74` IDs and preserves stars, story IDs `s1`–`s30`, known dialogue IDs and exact v51 dictionary source keys, and imports story/dialogue completion, content favorites, known/mastered dictionary words and user-created PLUS vocabulary (including its stable per-word key). A browser-side owner marker prevents the same guest snapshot from silently copying into a different account. The older PLUS SRS box schedule for both fixed and custom words is retained as a skipped recovery record with an explicit incompatibility reason; it is not activated under the v51 review algorithm. XP, coins, streaks, inventory, rewards and entitlements are not promoted into authoritative account data.
- A typed v51 vocabulary-review RPC client contract exists, but the visible review-centre/session UI has not yet been wired to it.
- Economy and activity RPCs are restricted to `service_role`; they still need a trusted server/Edge Function that verifies the source event and calculates the allowed reward before calling them. Never accept browser-supplied XP, coin, inventory or activity claims as authoritative.
- Story/dialogue progress and content favorites are now included in guest import; ongoing post-login story/dialogue sync and complete preferences synchronization remain open.
- The existing AI Edge Function source is not deployed; it must be verified against the new timezone-aware quota RPC before any rollout.

## Remaining implementation work

1. Build and test trusted server-side entry points for lesson/review activity and economy rewards. Derive the user from a verified JWT and compute XP/coins/inventory from server-owned rules/content; do not forward client-provided reward amounts.
2. Integrate the v51 review service into the actual review UI and preserve local/guest fallback until cloud sync is confirmed.
3. Review and map any remaining legacy content IDs that cannot be proven against the current v51 manifest. Keep the legacy PLUS SRS recovery snapshot separate until a deliberate conversion strategy is approved; never import raw XP/coin balances without verified provenance.
4. Add ongoing story/dialogue progress synchronization and finish preferences/favorites sync with conflict handling.
5. Verify the AI Edge Function for auth, input validation, quota exhaustion, provider failures and server-only secrets; do not deploy it yet.
6. Generate current database TypeScript types and run the complete app CI and combined database CI on the final branch head.
7. Prepare a separate production rollout/rollback plan, review Supabase advisors, and request explicit approval before applying migrations or deploying functions.

## Review status

The combined local acceptance baseline for the prior six-migration set is the clean reset and 141-assertion pass in run #53145048022. The expanded guest-import suite now contains 30 pgTAP assertions. The first complete run for the expanded seven-migration set is still pending; the new migration is not considered verified until that run passes. No hosted deployment has occurred.

PR #27 remains a draft, stacked against `docs/database-integration-gap-audit`. This work is not merged to `main`. Local verification is complete for the earlier six-migration set. The expanded guest import is implemented in the working branch, but its final clean-reset database run is still pending; application integration and production rollout remain open gates.
