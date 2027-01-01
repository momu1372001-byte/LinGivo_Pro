begin;
select plan(5);

select ok(
  has_table_privilege('authenticated', 'public.lesson_attempts', 'select'),
  'learners can read their own attempt history'
);
select ok(
  not has_table_privilege('authenticated', 'public.lesson_attempts', 'insert'),
  'authenticated browser clients cannot mint lesson attempts'
);
select ok(
  not has_table_privilege('authenticated', 'public.lesson_attempts', 'update'),
  'authenticated browser clients cannot rewrite attempt scores'
);
select ok(
  not has_table_privilege('authenticated', 'public.lesson_attempts', 'delete'),
  'authenticated browser clients cannot erase attempt evidence'
);
select ok(
  has_table_privilege('service_role', 'public.lesson_attempts', 'insert'),
  'trusted server-side components can persist validated attempts'
);

select * from finish();
rollback;
