begin;
select plan(3);
select ok(
  exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='lesson_attempts'
      and column_name='request_fingerprint' and is_nullable='NO'),
  'lesson attempts retain a non-null idempotency request fingerprint'
);
select ok(
  exists (select 1 from pg_indexes
    where schemaname='public' and tablename='lesson_attempts'
      and indexname='lesson_attempts_user_lesson_attempt_no_uidx'),
  'attempt sequence is indexed per learner and lesson'
);
select ok(
  not has_table_privilege('authenticated','public.lesson_attempts','insert'),
  'attempt evidence remains server-write-only after the fingerprint migration'
);
select * from finish();
rollback;
