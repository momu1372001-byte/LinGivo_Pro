# Phase 8 — Authentication and Supabase

## Implemented in this phase branch

- Optional Supabase client configured from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- Session restoration and auth-state subscription.
- Email/password sign-up and sign-in, sign-out, and password-reset email flow.
- Display-name metadata on sign-up.
- Signed-in lesson progress is stored under a per-account local key, merged with that account's cloud rows by latest completion timestamp and synchronized through an owner-scoped upsert. Guest progress remains separate, preventing one account's local progress from being uploaded to another account on a shared device.
- Arabic account screen with explicit unconfigured state; local guest use remains available without Supabase credentials.
- PostgreSQL migration for profiles, lesson progress, preferences and vocabulary favorites.
- Row Level Security (RLS) restricts each authenticated user to rows whose `user_id` (or profile `id`) matches `auth.uid()`.

## Supabase project setup

1. Create a Supabase project.
2. In Project Settings → API, copy the Project URL and public anon/publishable key.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in local `.env.local` and deployment environment variables.
4. Apply `supabase/migrations/202612280001_initial_user_data.sql` in the Supabase SQL Editor or using the Supabase CLI.
5. Configure Authentication → URL Configuration with the exact application origin used for sign-in and password-reset redirects.
6. Configure email confirmation and SMTP in Supabase Auth. If confirmation is enabled, the app asks the user to verify their email before signing in.

## Security boundaries

- The anon/publishable key is intended for browser/mobile clients and is not a secret; RLS is mandatory.
- Never put a Supabase service-role key in a `VITE_*` variable or client code.
- Lingivo does not store passwords. Supabase Auth handles credential storage and verification.
- All user tables have RLS enabled and explicit ownership policies.
- This phase does not grant payment, subscription entitlement, or admin privileges.

## External setup and remaining verification

- CI validates TypeScript, lint, build and phase-specific auth source checks.
- A live auth test requires a Supabase project URL/key, a configured redirect origin and an email provider. Credentials are intentionally not committed.
- Apply the migration to the target Supabase project before using the user-data tables.
- Mobile deep-link return flows and physical-device email confirmation require end-to-end testing after app identifiers and redirect URLs are finalized.
