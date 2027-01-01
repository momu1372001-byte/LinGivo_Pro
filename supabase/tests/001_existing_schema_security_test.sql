begin;

select plan(10);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.profiles'::regclass),
  'profiles has row level security enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.lesson_progress'::regclass),
  'lesson_progress has row level security enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.user_preferences'::regclass),
  'user_preferences has row level security enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.vocabulary_favorites'::regclass),
  'vocabulary_favorites has row level security enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.ai_usage_events'::regclass),
  'ai_usage_events has row level security enabled'
);

select ok(
  exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'Users can read own profile'),
  'profiles has an owner-scoped SELECT policy'
);
select ok(
  exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lesson_progress' and cmd = 'ALL'),
  'lesson_progress has an owner-scoped policy'
);
select ok(
  exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_preferences' and cmd = 'ALL'),
  'user_preferences has an owner-scoped policy'
);
select ok(
  exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'vocabulary_favorites' and cmd = 'ALL'),
  'vocabulary_favorites has an owner-scoped policy'
);

select ok(
  not has_function_privilege('anon', 'public.consume_ai_request(uuid,integer)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.consume_ai_request(uuid,integer)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.consume_ai_request(uuid,integer)', 'EXECUTE'),
  'AI quota RPC is callable only by service_role'
);

select * from finish();
rollback;
