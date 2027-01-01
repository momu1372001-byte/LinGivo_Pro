begin;
select plan(5);
insert into auth.users(id,email) values
 ('d7777777-7777-4777-8777-777777777777','content-reward-a@example.test')
on conflict (id) do nothing;

set local role service_role;
select is(
  public.start_learning_session(
    'd7777777-7777-4777-8777-777777777777',
    'd7777777-7777-4777-8777-777777777701','story','s1'
  )->>'status',
  'active',
  'story session can be started'
);
select throws_ok(
  $$select public.grant_v51_content_completion_reward(
    'd7777777-7777-4777-8777-777777777777','story','s1',
    'd7777777-7777-4777-8777-777777777701',
    'd7777777-7777-4777-8777-777777777702')$$,
  '42501',
  'A completed server-measured content session is required',
  'unfinished or too-short sessions cannot grant a story reward'
);
update public.learning_sessions
set last_heartbeat_at=clock_timestamp()-interval '30 seconds'
where id='d7777777-7777-4777-8777-777777777701';
select public.heartbeat_learning_session(
  'd7777777-7777-4777-8777-777777777777',
  'd7777777-7777-4777-8777-777777777701'
);
select public.record_learning_session_event(
  'd7777777-7777-4777-8777-777777777777',
  'd7777777-7777-4777-8777-777777777701','story_page','page-1',0
);
select public.end_learning_session(
  'd7777777-7777-4777-8777-777777777777',
  'd7777777-7777-4777-8777-777777777701'
);
select is(
  (public.grant_v51_content_completion_reward(
    'd7777777-7777-4777-8777-777777777777','story','s1',
    'd7777777-7777-4777-8777-777777777701',
    'd7777777-7777-4777-8777-777777777703')->>'xp')::integer,
  15,
  'completed story grants its v51 15 XP reward'
);
select is(
  (public.grant_v51_content_completion_reward(
    'd7777777-7777-4777-8777-777777777777','story','s1',
    'd7777777-7777-4777-8777-777777777701',
    'd7777777-7777-4777-8777-777777777704')->>'already_claimed'),
  'true',
  'story reward cannot be claimed twice'
);
select is(
  (select coalesce(sum(amount),0)::integer from public.coin_ledger
   where user_id='d7777777-7777-4777-8777-777777777777' and source_type='story'),
  5,
  'story reward is recorded once in the coin ledger'
);
select * from finish();
rollback;
