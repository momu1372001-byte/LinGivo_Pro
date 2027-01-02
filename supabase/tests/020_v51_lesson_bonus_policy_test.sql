begin;
select plan(4);
insert into auth.users(id,email) values
 ('b9777777-7777-4777-8777-777777777777','lesson-bonus-test@example.test')
on conflict(id) do nothing;
insert into public.xp_ledger(user_id,amount,reason,source_type,source_id,idempotency_key)
values('b9777777-7777-4777-8777-777777777777',180,'fixture','fixture','prior-xp','b9777777-7777-4777-8777-777777777701');
insert into public.user_streak_state(user_id,current_streak,longest_streak,last_active_date)
values('b9777777-7777-4777-8777-777777777777',3,3,current_date);
insert into public.user_activity_days(user_id,local_date,time_zone,activity_count)
values('b9777777-7777-4777-8777-777777777777',current_date,'UTC',1);
set local role service_role;
select is(
 (public.grant_v51_lesson_completion_reward(
  'b9777777-7777-4777-8777-777777777777','bonus-lesson',4,4,4,3,
  'b9777777-7777-4777-8777-777777777702')->>'xp')::integer,
 53,
 'base XP remains correct when server bonus policies are applied'
);
select ok(
 (select coalesce(sum(amount),0)::integer from public.coin_ledger
  where user_id='b9777777-7777-4777-8777-777777777777' and source_id='bonus-lesson')
  between 73 and 85,
 'level-up, first-day streak, milestone and per-answer luck bonuses are issued by the server'
);
select is(
 (select coalesce(sum(amount),0)::integer from public.xp_ledger
  where user_id='b9777777-7777-4777-8777-777777777777'),
 233,
 'level-up bonus does not alter the trusted XP amount'
);
select is(
 (select count(*)::integer from public.user_achievements
  where user_id='b9777777-7777-4777-8777-777777777777' and achievement_revision='v51'),
 2,
 'XP and streak achievements unlock once and are stored server-side'
);
select * from finish();
rollback;
