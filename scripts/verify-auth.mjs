import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const [provider, page, migration, appShell, navigation, config, learningData] = await Promise.all([
  read('../src/features/auth/AuthProvider.tsx'),
  read('../src/features/auth/AuthPage.tsx'),
  read('../supabase/migrations/202612280001_initial_user_data.sql'),
  read('../src/app/AppShell.tsx'),
  read('../src/core/types/navigation.ts'),
  read('../src/app/configuration/appConfig.ts'),
  read('../src/services/supabase/learningData.ts'),
]);
for (const token of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']) assert.ok(config.includes(token), `Missing ${token}`);
for (const token of ['signInWithPassword', 'signUp', 'signOut', 'resetPasswordForEmail', 'onAuthStateChange']) assert.ok(provider.includes(token), `Missing auth operation: ${token}`);
for (const token of ['profiles', 'lesson_progress', 'user_preferences', 'vocabulary_favorites', 'enable row level security', 'auth.uid()']) assert.ok(migration.toLowerCase().includes(token.toLowerCase()), `Missing RLS schema element: ${token}`);
assert.ok(page.includes('استعادة'), 'Password recovery UI is missing');
assert.ok(appShell.includes('AuthProvider') && appShell.includes('AuthPage'), 'Auth is not wired into app shell');
assert.ok(navigation.includes("'account'"), 'Account route is missing');
assert.ok(provider.includes('PASSWORD_RECOVERY') && provider.includes('updateUser'), 'Password recovery completion is missing');
assert.ok(learningData.includes('syncLessonProgress') && learningData.includes('onConflict'), 'Cloud progress synchronization is missing');
assert.ok(appShell.includes('PROGRESS_KEY}.user.'), 'Per-account local progress isolation is missing');
console.log('Phase 8 auth checks passed.');
