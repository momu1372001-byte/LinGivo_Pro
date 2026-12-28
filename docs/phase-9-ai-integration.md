# Phase 9 — AI tutor integration

## Delivered in this branch

- Arabic-first AI tutor page with a conversational interface.
- Authenticated client requests routed through the Supabase Edge Function `lingivo-tutor`; the browser never calls OpenAI directly.
- Edge Function validates the Supabase user session, validates request size, truncates conversation context, and calls the OpenAI Responses API.
- OpenAI credentials and Supabase service-role credentials are server-side secrets only.
- A database-backed per-user daily quota (30 requests by default) is enforced atomically by a service-role-only PostgreSQL function.
- Clear UI states for unconfigured Supabase, signed-out users, loading, and service errors.
- Source-level phase verification is part of CI.

## Required deployment setup

1. Apply migrations in order, including `supabase/migrations/202612280002_ai_usage_limits.sql`.
2. Deploy the Edge Function: `supabase functions deploy lingivo-tutor`.
3. Set Edge Function secrets: `OPENAI_API_KEY`, `OPENAI_MODEL` (optional; defaults to `gpt-4.1-mini`), and optionally `APP_ORIGIN`.
4. Ensure the standard Supabase Edge Function environment provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
5. Keep all secrets in Supabase Function secrets. Never add OpenAI or service-role keys to `VITE_*` variables, the repository, or client bundles.
6. Configure the production app origin in `APP_ORIGIN` for a restrictive CORS policy.

## Limits and verification boundaries

- The default quota is 30 questions per authenticated user per database calendar day; change the Edge Function argument to adjust it.
- AI requests require a signed-in Supabase account. Guest mode remains available for non-AI app features.
- The verification script checks source contracts and routing; it does not prove that an OpenAI account, Edge Function deployment, billing, or live model call is configured.
- A live end-to-end test requires deployment and valid server-side secrets. No API key is committed.
- AI output can be inaccurate; the UI warns learners not to submit sensitive information.
