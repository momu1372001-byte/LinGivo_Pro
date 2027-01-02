begin;

select plan(6);

insert into auth.users (id, email)
values
  ('11111111-1111-4111-8111-111111111111', 'lingivo-rls-a@example.test'),
  ('22222222-2222-4222-8222-222222222222', 'lingivo-rls-b@example.test')
on conflict (id) do nothing;

insert into public.lesson_progress (user_id, lesson_id, percentage, completed_at)
values
  ('11111111-1111-4111-8111-111111111111', 'rls-test-lesson-a', 60, now()),
  ('22222222-2222-4222-8222-222222222222', 'rls-test-lesson-b', 80, now())
on conflict (user_id, lesson_id) do update
set percentage = excluded.percentage, completed_at = excluded.completed_at;

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',
  true
);

select is(
  (select count(*)::integer from public.lesson_progress),
  1,
  'user A sees only user A lesson progress'
);

select throws_ok(
  $$insert into public.lesson_progress (user_id, lesson_id, percentage)
    values ('22222222-2222-4222-8222-222222222222', 'rls-cross-user-insert', 10)$$,
  '42501',
  null,
  'user A cannot insert progress for user B'
);

select throws_ok(
  $$update public.lesson_progress
      set user_id = '22222222-2222-4222-8222-222222222222'
    where user_id = '11111111-1111-4111-8111-111111111111'
      and lesson_id = 'rls-test-lesson-a'$$,
  '42501',
  null,
  'user A cannot reassign ownership of a progress row'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}',
  true
);

select is(
  (select count(*)::integer from public.lesson_progress),
  1,
  'user B sees only user B lesson progress'
);

select is(
  (select count(*)::integer from public.profiles),
  1,
  'user B sees only user B profile'
);

select is(
  (select count(*)::integer from public.lesson_progress where lesson_id = 'rls-test-lesson-a'),
  0,
  'user B cannot read user A lesson progress'
);

select * from finish();
rollback;
