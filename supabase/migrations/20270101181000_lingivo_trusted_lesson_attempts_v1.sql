-- Persist a canonical request fingerprint so a retried lesson attempt can
-- be replayed safely, while reuse of the same operation id with changed answers
-- is rejected by the server endpoint.
alter table public.lesson_attempts
  add column if not exists request_fingerprint text not null default 'legacy-unverified';

create index if not exists lesson_attempts_user_lesson_attempt_no_uidx
  on public.lesson_attempts (user_id, lesson_id, attempt_no);
