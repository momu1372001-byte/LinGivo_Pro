import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const [service, page, edge, migration, shell, navigation, routes] = await Promise.all([
  read('../src/services/ai/aiTutor.ts'),
  read('../src/features/ai/AiTutorPage.tsx'),
  read('../supabase/functions/lingivo-tutor/index.ts'),
  read('../supabase/migrations/202612280002_ai_usage_limits.sql'),
  read('../src/app/AppShell.tsx'),
  read('../src/core/types/navigation.ts'),
  read('../src/app/router/routes.ts'),
]);
for (const token of ['functions.invoke', 'getSession', 'slice(-8)', '2000']) assert.ok(service.includes(token), `AI client missing ${token}`);
for (const token of ['OPENAI_API_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'auth.getUser', 'consume_ai_request', 'max_output_tokens', 'api.openai.com/v1/responses']) assert.ok(edge.includes(token), `Edge Function missing ${token}`);
for (const token of ['enable row level security', 'revoke all', 'service_role', 'p_daily_limit']) assert.ok(migration.toLowerCase().includes(token.toLowerCase()), `AI quota security missing ${token}`);
assert.ok(page.includes('useAuth') && page.includes('askLingivoTutor'), 'Tutor page is not connected to authenticated AI service');
assert.ok(shell.includes('AiTutorPage') && shell.includes("'tutor'"), 'Tutor page is not wired into app shell');
assert.ok(navigation.includes("| 'tutor'") && routes.includes("path: '/tutor'"), 'Tutor route is missing');
console.log('Phase 9 AI integration checks passed.');
