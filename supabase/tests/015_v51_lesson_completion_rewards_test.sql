begin;
select plan(6);
insert into auth.users(id,email) values
 ('c7777777-7777-4777-8777-777777777777','lesson-reward-a@example.test')
on conflict (id) do nothing;

select ok(not has_function_privilege('authenticated',
  'public.grant_v51_lesson_completion_reward(uuid,text,integer,integer,integer,integer,uuid)','execute'),
  'browser clients cannot mint lesson rewards');
select ok(has_function_privilege('service_role',
  'public.grant_v51_lesson_completion_reward(uuid,text,integer,integer,integer,integer,uuid)','execute'),
  'trusted lesson verifier can grant rewards');

set local role service_role;
select is(
  (public.grant_v51_lesson_completion_reward(
    'c7777777-7777-4777-8777-777777777777','v51-lesson-01',4,4,4,3,
    'c7777777-7777-4777-8777-777777777701')->>'xp')::integer,
  53,
  'perfect four-answer lesson grants 40 base XP, 10 perfect XP and 3 combo XP'
);
select is(
  (public.grant_v51_lesson_completion_reward(
    'c7777777-7777-4777-8777-777777777777','v51-lesson-01',4,4,4,3,
    'c7777777-7777-4777-8777-777777777702')->>'already_claimed'),
  'true',
  'replaying the same lesson cannot grant its completion reward twice'
);
select is(
  (select coalesce(sum(amount),0)::integer from public.xp_ledger
   where user_id='c7777777-7777-4777-8777-777777777777' and source_type='lesson'),
  53,
  'lesson reward is written once to the trusted XP ledger'
);
select ok(
  (select coalesce(sum(amount),0)::integer from public.coin_ledger
   where user_id='c7777777-7777-4777-8777-777777777777' and source_type='lesson')
  between 11 and 23,
  'perfect three-star lesson grants base completion, star coins and server-randomized v51 luck coins once'
);
select * from finish();
rollback;
