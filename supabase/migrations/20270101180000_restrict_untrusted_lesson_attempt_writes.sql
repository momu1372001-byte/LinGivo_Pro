-- Authenticated clients may read their own attempt history, but cannot mint
-- completion evidence by inserting browser-calculated scores.
revoke insert, update, delete on table public.lesson_attempts from anon, authenticated;
grant all on table public.lesson_attempts to service_role;

comment on table public.lesson_attempts is
  'Trusted lesson attempt records. Writes are restricted to service-side validation; browser clients cannot submit scores or completion claims directly.';
