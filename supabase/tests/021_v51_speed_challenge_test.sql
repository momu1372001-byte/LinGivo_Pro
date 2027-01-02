begin;
select plan(9);

insert into auth.users(id,email)
values ('c8777777-7777-4777-8777-777777777777','speed-challenge-test@example.test')
on conflict (id) do nothing;

select ok(
  not has_table_privilege('authenticated','public.v51_training_challenge_attempts','select')
  and not has_table_privilege('authenticated','public.v51_training_challenge_attempts','insert'),
  'browser clients cannot read answer keys or create challenge attempts'
);
select ok(
  not has_function_privilege('authenticated','public.record_v51_speed_challenge_result(uuid,uuid,integer)','execute'),
  'browser clients cannot mint speed challenge rewards'
);
select ok(
  has_function_privilege('service_role','public.record_v51_speed_challenge_result(uuid,uuid,integer)','execute'),
  'trusted challenge verifier can record results'
);

set local role service_role;

insert into public.v51_training_challenge_attempts(
  id,user_id,operation_id,challenge_type,question_set,expires_at
) values (
  'c8777777-7777-4777-8777-777777777701',
  'c8777777-7777-4777-8777-777777777777',
  'c8777777-7777-4777-8777-777777777702',
  'speed',
  jsonb_build_array(
    jsonb_build_object('id','q1','answer','one'),
    jsonb_build_object('id','q2','answer','two'),
    jsonb_build_object('id','q3','answer','three'),
    jsonb_build_object('id','q4','answer','four'),
    jsonb_build_object('id','q5','answer','five'),
    jsonb_build_object('id','q6','answer','six'),
    jsonb_build_object('id','q7','answer','seven'),
    jsonb_build_object('id','q8','answer','eight'),
    jsonb_build_object('id','q9','answer','nine'),
    jsonb_build_object('id','q10','answer','ten')
  ),
  clock_timestamp()+interval '1 minute'
);

select is(
  (public.record_v51_speed_challenge_result(
    'c8777777-7777-4777-8777-777777777777',
    'c8777777-7777-4777-8777-777777777701',10
  )->>'score')::integer,
  10,
  'trusted speed challenge score is recorded'
);
select ok(
  exists(select 1 from public.user_achievements
    where user_id='c8777777-7777-4777-8777-777777777777'
      and achievement_id='sp10' and achievement_revision='v51'),
  'verified score of ten unlocks the v51 speed achievement'
);
select is(
  (select coalesce(sum(amount),0)::integer from public.xp_ledger
    where user_id='c8777777-7777-4777-8777-777777777777' and source_type='training_challenge'),
  10,
  'speed challenge XP is written once to the trusted ledger'
);
select is(
  (select coalesce(sum(amount),0)::integer from public.coin_ledger
    where user_id='c8777777-7777-4777-8777-777777777777' and source_type='training_challenge'),
  15,
  'new record and speed achievement bonuses are granted once'
);
select is(
  (public.record_v51_speed_challenge_result(
    'c8777777-7777-4777-8777-777777777777',
    'c8777777-7777-4777-8777-777777777701',0
  )->>'already_completed'),
  'true',
  'replaying a completed challenge cannot change its score or rewards'
);
select is(
  (select count(*)::integer from public.xp_ledger
    where user_id='c8777777-7777-4777-8777-777777777777' and source_type='training_challenge'),
  1,
  'challenge replay leaves a single XP ledger entry'
);

select * from finish();
rollback;
