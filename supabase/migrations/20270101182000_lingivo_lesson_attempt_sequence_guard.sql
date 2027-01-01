-- Serialize attempt numbering at the database boundary. The unique index
-- rejects concurrent count-then-insert collisions instead of storing duplicate
-- attempt sequence numbers for one learner and lesson.
create unique index if not exists lesson_attempts_user_lesson_attempt_no_unique
  on public.lesson_attempts (user_id, lesson_id, attempt_no);
