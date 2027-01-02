begin;
select plan(15);

insert into auth.users (id, email)
values
  ('53333333-3333-4333-8333-333333333333', 'lingivo-quota-zone@example.test'),
  ('54444444-4444-4444-8444-444444444444', 'lingivo-quota-invalid-zone@example.test')
on conflict (id) do nothing;

insert into public.user_preferences (user_id, time_zone)
values
  ('53333333-3333-4333-8333-333333333333', 'America/New_York'),
  ('54444444-4444-4444-8444-444444444444', 'Not/A_Real_Time_Zone');

insert into public.ai_usage_events (user_id, created_at)
values
  (
    '53333333-3333-4333-8333-333333333333',
    (((now() at time zone 'America/New_York')::date - 1)::timestamp at time zone 'America/New_York') + interval '12 hours'
  ),
  (
    '54444444-4444-4444-8444-444444444444',
    (((now() at time zone 'UTC')::date - 1)::timestamp at time zone 'UTC') + interval '12 hours'
  );

select ok(
  public.consume_ai_request('53333333-3333-4333-8333-333333333333', 1),
  'previous New York local day does not consume today quota'
);
select ok(
  not public.consume_ai_request('53333333-3333-4333-8333-333333333333', 1),
  'New York learner is denied after reaching the daily limit'
);
select ok(
  public.consume_ai_request('54444444-4444-4444-8444-444444444444', 1),
  'invalid time zone safely falls back to UTC'
);
select ok(
  not public.consume_ai_request('54444444-4444-4444-8444-444444444444', 1),
  'UTC fallback still enforces the daily limit'
);
select is(
  (select count(*)::integer from public.ai_usage_events where user_id = '53333333-3333-4333-8333-333333333333'),
  2,
  'quota history retains previous-day event and records one current-day request'
);


insert into auth.users (id, email)
values ('55555555-5555-4555-8555-555555555555', 'lingivo-srs@example.test')
on conflict (id) do nothing;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"55555555-5555-4555-8555-555555555555","role":"authenticated"}',true);

select is(
  (public.apply_vocabulary_review('word-v51','v51',2::smallint,'66666666-6666-4666-8666-666666666601')->>'learning_step')::integer,
  1,
  'v51 good grade advances the first 1-minute step to the 10-minute step'
);
select is(
  (public.apply_vocabulary_review('word-v51','v51',2::smallint,'66666666-6666-4666-8666-666666666602')->>'interval_days')::numeric,
  4::numeric,
  'v51 good grade after the 10-minute step graduates to a 4-day interval'
);
select ok(
  (public.apply_vocabulary_review('word-v51','v51',2::smallint,'66666666-6666-4666-8666-666666666602')->>'already_applied')::boolean,
  'repeating the same operation id is idempotent'
);
select throws_ok(
  $sql$select public.apply_vocabulary_review('word-v51','v51',3::smallint,'66666666-6666-4666-8666-666666666602')$sql$,
  '22023', null,
  'reusing an idempotency key with a different grade is rejected'
);
select is(
  (select count(*)::integer from public.vocabulary_review_events where user_id='55555555-5555-4555-8555-555555555555'),
  2,
  'duplicate operation does not create another review event'
);
select is(
  (public.apply_vocabulary_review('lapse-v51','v51',3::smallint,'66666666-6666-4666-8666-666666666603')->>'interval_days')::numeric,
  4::numeric,
  'easy grade on a new card graduates directly to four days'
);
select ok(
  (public.apply_vocabulary_review('lapse-v51','v51',0::smallint,'66666666-6666-4666-8666-666666666604')->>'learning_active')::boolean
  and (public.apply_vocabulary_review('lapse-v51','v51',0::smallint,'66666666-6666-4666-8666-666666666604')->>'lapse_count')::integer = 1,
  'forgotten graduated card returns to the one-minute learning steps'
);
select is(
  (public.apply_vocabulary_review('lapse-v51','v51',2::smallint,'66666666-6666-4666-8666-666666666605')->>'learning_step')::integer,
  1,
  'good grade after lapse advances to the ten-minute step'
);
select is(
  (public.apply_vocabulary_review('lapse-v51','v51',2::smallint,'66666666-6666-4666-8666-666666666606')->>'interval_days')::numeric,
  2::numeric,
  'good grade after both learning steps restores at 40 percent of the previous interval'
);
select ok(
  not has_table_privilege('authenticated','public.vocabulary_review_state','delete')
  and not has_table_privilege('authenticated','public.vocabulary_review_state','insert')
  and not has_table_privilege('authenticated','public.vocabulary_review_state','update')
  and not has_table_privilege('authenticated','public.vocabulary_review_events','insert'),
  'clients cannot write review events or schedules outside the validated RPC'
);
select * from finish();
rollback;
