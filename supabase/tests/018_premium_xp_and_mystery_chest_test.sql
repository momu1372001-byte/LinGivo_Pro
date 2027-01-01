begin;
select plan(6);
insert into auth.users(id,email) values
 ('f7777777-7777-4777-8777-777777777777','premium-and-chest-test@example.test')
on conflict (id) do nothing;
insert into public.user_entitlements(user_id,entitlement_key,status,valid_from,source)
values ('f7777777-7777-4777-8777-777777777777','premium','active',now()-interval '1 minute','test');

set local role service_role;
select is(
  (public.grant_v51_lesson_completion_reward(
    'f7777777-7777-4777-8777-777777777777','premium-lesson',4,4,4,3,
    'f7777777-7777-4777-8777-777777777701')->>'xp')::integer,
  80,
  'active premium entitlement applies the v51 50 percent lesson XP multiplier'
);
select is(
  (select coalesce(sum(amount),0)::integer from public.xp_ledger
   where user_id='f7777777-7777-4777-8777-777777777777' and source_id='premium-lesson'),
  80,
  'premium XP multiplier is persisted in the trusted XP ledger'
);
insert into public.reward_claims(user_id,reward_type,reward_id,idempotency_key)
select 'f7777777-7777-4777-8777-777777777777','lesson_completion','fixture-'||n,
  ('f7777777-7777-4777-8777-77777777770'||n)::uuid
from generate_series(1,3) n;
select is(
  public.claim_v51_mystery_chest(
    'f7777777-7777-4777-8777-777777777777',
    'f7777777-7777-4777-8777-777777777704')->>'status',
  'claimed',
  'four verified lesson completions unlock the first mystery chest'
);
select is(
  public.claim_v51_mystery_chest(
    'f7777777-7777-4777-8777-777777777777',
    'f7777777-7777-4777-8777-777777777705')->>'already_claimed',
  'true',
  'the same mystery chest cannot be claimed twice'
);
select is(
  (select count(*)::integer from public.reward_claims
   where user_id='f7777777-7777-4777-8777-777777777777' and reward_type='mystery_chest'),
  1,
  'only one claim is persisted for the unlocked chest'
);
select ok(
  (select count(*)=1 from public.xp_ledger where user_id='f7777777-7777-4777-8777-777777777777' and source_id='premium-lesson'),
  'the premium lesson reward is represented by one ledger entry'
);
select * from finish();
rollback;
