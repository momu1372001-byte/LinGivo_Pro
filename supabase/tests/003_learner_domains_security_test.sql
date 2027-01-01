begin;
select plan(16);

select is(
  (select count(*)::integer
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relname = any(array[
       'lesson_attempts','lesson_node_progress','vocabulary_learning_state',
       'vocabulary_review_state','vocabulary_review_events','user_activity_days',
       'xp_ledger','coin_ledger','user_inventory','reward_claims','user_unlocks',
       'user_story_progress','user_dialogue_progress','user_achievements',
       'daily_task_progress','user_entitlements','account_import_batches',
       'account_import_items','user_operation_receipts'
     ])),
  19,
  'all 19 learner-domain tables exist'
);

select is(
  (select count(*)::integer
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relname = any(array[
       'lesson_attempts','lesson_node_progress','vocabulary_learning_state',
       'vocabulary_review_state','vocabulary_review_events','user_activity_days',
       'xp_ledger','coin_ledger','user_inventory','reward_claims','user_unlocks',
       'user_story_progress','user_dialogue_progress','user_achievements',
       'daily_task_progress','user_entitlements','account_import_batches',
       'account_import_items','user_operation_receipts'
     ])
     and c.relrowsecurity),
  19,
  'RLS is enabled on every learner-domain table'
);

select is(
  (select count(*)::integer from pg_policies
   where schemaname = 'public' and policyname like '%_select_own'),
  19,
  'every learner-domain table has an owner-scoped SELECT policy'
);

select is(
  (select count(*)::integer
   from unnest(array[
     'lesson_attempts','lesson_node_progress','vocabulary_learning_state',
     'vocabulary_review_state','vocabulary_review_events','user_activity_days',
     'xp_ledger','coin_ledger','user_inventory','reward_claims','user_unlocks',
     'user_story_progress','user_dialogue_progress','user_achievements',
     'daily_task_progress','user_entitlements','account_import_batches',
     'account_import_items','user_operation_receipts'
   ]) as t(name)
   where has_table_privilege('anon', 'public.' || name, 'select')),
  0,
  'anon has no direct SELECT grants on learner-domain tables'
);

select is(
  (select count(*)::integer
   from unnest(array[
     'lesson_attempts','lesson_node_progress','vocabulary_learning_state',
     'vocabulary_review_state','vocabulary_review_events','user_activity_days',
     'xp_ledger','coin_ledger','user_inventory','reward_claims','user_unlocks',
     'user_story_progress','user_dialogue_progress','user_achievements',
     'daily_task_progress','user_entitlements','account_import_batches',
     'account_import_items','user_operation_receipts'
   ]) as t(name)
   where has_table_privilege('authenticated', 'public.' || name, 'select')),
  19,
  'authenticated has the intended SELECT grant on all learner-domain tables'
);

select ok(
  has_table_privilege('authenticated', 'public.lesson_attempts', 'insert')
  and not has_table_privilege('authenticated', 'public.lesson_attempts', 'update'),
  'lesson attempts are append-only for clients'
);

select ok(
  has_table_privilege('authenticated', 'public.lesson_node_progress', 'insert')
  and has_table_privilege('authenticated', 'public.lesson_node_progress', 'update'),
  'lesson node progress allows owner-scoped create and update'
);

select ok(
  has_table_privilege('authenticated', 'public.vocabulary_review_events', 'insert')
  and not has_table_privilege('authenticated', 'public.vocabulary_review_events', 'update'),
  'vocabulary review events are append-only for clients'
);

select ok(
  has_table_privilege('authenticated', 'public.vocabulary_review_state', 'insert')
  and has_table_privilege('authenticated', 'public.vocabulary_review_state', 'update'),
  'vocabulary review state allows owner-scoped create and update'
);

select ok(
  not has_table_privilege('authenticated', 'public.xp_ledger', 'insert')
  and not has_table_privilege('authenticated', 'public.xp_ledger', 'update'),
  'clients cannot mint or edit XP ledger entries'
);

select ok(
  not has_table_privilege('authenticated', 'public.coin_ledger', 'insert')
  and not has_table_privilege('authenticated', 'public.coin_ledger', 'update'),
  'clients cannot mint or edit coin ledger entries'
);

select ok(
  not has_table_privilege('authenticated', 'public.user_inventory', 'update')
  and not has_table_privilege('authenticated', 'public.reward_claims', 'insert'),
  'clients cannot directly change inventory or claim rewards'
);

select ok(
  not has_table_privilege('authenticated', 'public.user_entitlements', 'insert')
  and not has_table_privilege('authenticated', 'public.user_entitlements', 'update'),
  'clients cannot self-assign or edit entitlements'
);

select ok(
  not has_table_privilege('authenticated', 'public.account_import_batches', 'insert')
  and not has_table_privilege('authenticated', 'public.account_import_items', 'insert')
  and not has_table_privilege('authenticated', 'public.user_operation_receipts', 'insert'),
  'import batches, import audit items and operation receipts are server-managed'
);

select ok(
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'user_preferences' and column_name = 'time_zone')
  and exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'user_preferences' and column_name = 'ui_locale'),
  'preferences include explicit timezone and supported UI locale fields'
);

select ok(
  has_table_privilege('service_role', 'public.xp_ledger', 'insert')
  and has_table_privilege('service_role', 'public.coin_ledger', 'insert')
  and has_table_privilege('service_role', 'public.reward_claims', 'insert'),
  'service role can perform trusted economy writes'
);

select * from finish();
rollback;
