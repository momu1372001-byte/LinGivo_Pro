begin;
select plan(2);
select ok(
  exists (select 1 from pg_indexes where schemaname='public'
    and tablename='lesson_attempts'
    and indexname='lesson_attempts_user_lesson_attempt_no_unique'
    and indexdef ilike '%unique%'),
  'attempt sequence numbers are unique per learner and lesson'
);
select ok(
  not has_table_privilege('authenticated','public.lesson_attempts','insert'),
  'the unique attempt sequence does not reopen browser write access'
);
select * from finish();
rollback;
