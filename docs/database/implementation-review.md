# Database implementation review — current working branch

Date: 2027-01-01
Branch: `database/implementation-free-plan`

## Verified repository state

- The two original migrations remain unchanged.
- The additive migration `20270101123918_lingivo_learner_domains_v1.sql` is present and creates 19 learner-domain tables.
- Database workflows `.github/workflows/database-ci.yml` and `.github/workflows/database-schema-expansion.yml` are present.
- pgTAP files `001_existing_schema_security_test.sql`, `002_owner_isolation_test.sql`, and `003_learner_domains_security_test.sql` are present.
- The latest branch commit is `097f4fb393175bef5b6d40e1650a38dce38cb571`.
- No GitHub Actions workflow run is currently returned for that latest commit. Therefore the SQL and tests are not yet considered verified by CI.

## First-pass review findings — not yet a deployment approval

1. The 19-table migration is additive and preserves the original tables, which is the correct compatibility direction.
2. The new security test checks grants and RLS metadata, but it does not exercise cross-user row isolation for all 19 tables. The existing two-user test covers only the original lesson-progress table.
3. The existing `consume_ai_request` function still uses `date_trunc('day', now())` without an explicit user timezone. Adding `user_preferences.time_zone` does not by itself fix the quota boundary.
4. The migration introduces ledger, reward, entitlement, activity and import tables, but no trusted transactional RPCs for reward issuance, activity aggregation, SRS event application or guest import are included yet. These domains are schema foundations, not complete application workflows.
5. The React application currently has direct Supabase persistence for lesson progress only. Other learner domains still need typed repositories and local-first synchronization.
6. `lesson_progress` retains its legacy key and timestamp semantics for compatibility. Content-revision and monotonic conflict behavior still need a forward-compatible implementation decision.
7. Legacy XP, coins, inventory, premium flags and ambiguous `he1`/`he_plus` fields must not be imported as authoritative balances or entitlements without verified provenance and semantics.

## Next verification gates

- Run the committed migrations from an empty local Supabase database using the repository CI workflow.
- Fix any SQL or pgTAP failures before extending the schema.
- Add real two-user RLS tests for each owner-scoped table and negative insert/update tests.
- Define and test timezone-aware AI quota behavior.
- Implement narrow, idempotent trusted operations for reward/economy, SRS, activity and import before enabling client flows.
- Add application repositories and sync tests while retaining guest/local storage fallback.
- Keep hosted Supabase unchanged until a separate explicit production rollout approval.
