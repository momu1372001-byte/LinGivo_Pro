begin;
select plan(9);

insert into auth.users(id,email) values
 ('a7777777-7777-4777-8777-777777777777','daily-task-a@example.test')
on conflict (id) do nothing;
insert into public.user_preferences(user_id,time_zone)
values ('a7777777-7777-4777-8777-777777777777','UTC')
on conflict (user_id) do update set time_zone='UTC';

select ok(not has_function_privilege('authenticated','public.claim_v51_daily_task(uuid,text,uuid)','execute'),
  'browser clients cannot claim daily rewards directly');
select ok(has_function_privilege('service_role','public.claim_v51_daily_task(uuid,text,uuid)','execute'),
  'trusted server can evaluate and claim daily tasks');

insert into public.xp_ledger(user_id,amount,reason,source_type,source_id,idempotency_key)
values ('a7777777-7777-4777-8777-777777777777',30,'test verified XP','test','lesson-1',
 'a7777777-7777-4777-8777-777777777701');
insert into public.vocabulary_review_events(user_id,word_id,content_revision,grade,reviewed_at,algorithm_version,client_operation_id)
select 'a7777777-7777-4777-8777-777777777777','word-'||n,'v51',4,now(),'v51',('a7777777-7777-4777-8777-77777777770'||n)::uuid
from generate_series(1,5) n;
insert into public.user_activity_days(user_id,local_date,time_zone,active_seconds)
values ('a7777777-7777-4777-8777-777777777777',current_date,'UTC',299)
on conflict (user_id,local_date) do update set active_seconds=299;

set local role service_role;
select is(
  public.claim_v51_daily_task('a7777777-7777-4777-8777-777777777777','xp',
    'a7777777-7777-4777-8777-777777777702')->>'status',
  'claimed',
  '30 trusted XP completes and claims the XP task'
);
select is(
  public.claim_v51_daily_task('a7777777-7777-4777-8777-777777777777','cd',
    'a7777777-7777-4777-8777-777777777703')->>'status',
  'claimed',
  'five persisted review events complete and claim the card task'
);
select is(
  public.claim_v51_daily_task('a7777777-7777-4777-8777-777777777777','mn',
    'a7777777-7777-4777-8777-777777777704')->>'status',
  'in_progress',
  '299 trusted active seconds do not satisfy the five-minute task'
);
insert into public.user_activity_days(user_id,local_date,time_zone,active_seconds)
values ('a7777777-7777-4777-8777-777777777777',current_date,'UTC',300)
on conflict (user_id,local_date) do update set active_seconds=300;
select is(
  public.claim_v51_daily_task('a7777777-7777-4777-8777-777777777777','mn',
    'a7777777-7777-4777-8777-777777777705')->>'status',
  'claimed',
  '300 trusted active seconds complete and claim the study task'
);
select is(
  (select coalesce(sum(amount),0)::bigint from public.coin_ledger
   where user_id='a7777777-7777-4777-8777-777777777777' and source_type='daily_task'),
  30::bigint,
  'three different daily task claims grant exactly ten coins each'
);
select is(
  public.claim_v51_daily_task('a7777777-7777-4777-8777-777777777777','xp',
    'a7777777-7777-4777-8777-777777777702')->>'already_claimed',
  'true',
  'replaying an already claimed task cannot grant another reward'
);
select is(
  (select count(*)::integer from public.reward_claims
   where user_id='a7777777-7777-4777-8777-777777777777' and reward_type='daily_task'),
  3,
  'one reward claim is persisted per task and local day'
);

select * from finish();
rollback;
