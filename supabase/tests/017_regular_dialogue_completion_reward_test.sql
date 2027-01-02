begin;
select plan(4);
insert into auth.users(id,email) values
 ('e7777777-7777-4777-8777-777777777777','regular-dialogue-reward@example.test')
on conflict (id) do nothing;
set local role service_role;
select public.start_learning_session(
  'e7777777-7777-4777-8777-777777777777',
  'e7777777-7777-4777-8777-777777777701','dialogue','lesson:dialogue-1'
);
update public.learning_sessions
set last_heartbeat_at=clock_timestamp()-interval '30 seconds'
where id='e7777777-7777-4777-8777-777777777701';
select public.heartbeat_learning_session(
  'e7777777-7777-4777-8777-777777777777',
  'e7777777-7777-4777-8777-777777777701'
);
select public.record_learning_session_event(
  'e7777777-7777-4777-8777-777777777777',
  'e7777777-7777-4777-8777-777777777701','dialogue_quiz_answer','quiz-1',0
);
select public.end_learning_session(
  'e7777777-7777-4777-8777-777777777777',
  'e7777777-7777-4777-8777-777777777701'
);
select is(
  (public.grant_v51_content_completion_reward(
    'e7777777-7777-4777-8777-777777777777','dialogue','lesson:dialogue-1',
    'e7777777-7777-4777-8777-777777777701',
    'e7777777-7777-4777-8777-777777777702')->>'xp')::integer,
  0,
  'regular dialogue lesson does not mint roleplay XP'
);
select is(
  (select coalesce(sum(amount),0)::integer from public.coin_ledger
   where user_id='e7777777-7777-4777-8777-777777777777' and source_type='dialogue'),
  5,
  'regular dialogue lesson grants the original five-coin reward'
);
select is(
  (public.grant_v51_content_completion_reward(
    'e7777777-7777-4777-8777-777777777777','dialogue','lesson:dialogue-1',
    'e7777777-7777-4777-8777-777777777701',
    'e7777777-7777-4777-8777-777777777703')->>'already_claimed'),
  'true',
  'regular dialogue reward cannot be claimed twice'
);
select is(
  (select coalesce(sum(amount),0)::integer from public.xp_ledger
   where user_id='e7777777-7777-4777-8777-777777777777'),
  0,
  'regular dialogue completion writes no XP ledger amount'
);
select * from finish();
rollback;
