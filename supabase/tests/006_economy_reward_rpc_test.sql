begin;
select plan(11);

insert into auth.users (id, email)
values ('76666666-6666-4666-8666-666666666666', 'lingivo-economy@example.test')
on conflict (id) do nothing;

select ok(
  not has_function_privilege(
    'authenticated',
    'public.apply_economy_reward(uuid,text,text,date,integer,bigint,jsonb,uuid,text,text,text)',
    'execute'
  ),
  'authenticated clients cannot execute the economy reward RPC'
);
select ok(
  has_function_privilege(
    'service_role',
    'public.apply_economy_reward(uuid,text,text,date,integer,bigint,jsonb,uuid,text,text,text)',
    'execute'
  ),
  'only the trusted service role is granted reward execution'
);

set local role service_role;
select is(
  (public.apply_economy_reward(
    '76666666-6666-4666-8666-666666666666','daily','task-2027-01-01',date '2027-01-01',
    25,40,'{"hint":3,"shield":1}'::jsonb,
    '86666666-6666-4666-8666-666666666601','daily_task','task-2027-01-01','Daily task reward'
  )->>'xp_delta')::integer,
  25,
  'trusted reward call returns the granted XP'
);
select is(
  (select coalesce(sum(amount),0)::bigint from public.xp_ledger
   where user_id='76666666-6666-4666-8666-666666666666'),
  25::bigint,
  'XP is recorded in the immutable ledger'
);
select is(
  (select coalesce(sum(amount),0)::bigint from public.coin_ledger
   where user_id='76666666-6666-4666-8666-666666666666'),
  40::bigint,
  'coins are recorded in the immutable ledger'
);
select is(
  (select quantity from public.user_inventory
   where user_id='76666666-6666-4666-8666-666666666666' and item_id='hint'),
  3,
  'inventory quantities are granted atomically'
);
select ok(
  (public.apply_economy_reward(
    '76666666-6666-4666-8666-666666666666','daily','task-2027-01-01',date '2027-01-01',
    25,40,'{"hint":3,"shield":1}'::jsonb,
    '86666666-6666-4666-8666-666666666601','daily_task','task-2027-01-01','Daily task reward'
  )->>'already_applied')::boolean,
  'repeating the same operation is idempotent'
);
select is(
  (select count(*)::integer from public.reward_claims
   where user_id='76666666-6666-4666-8666-666666666666'),
  1,
  'duplicate request creates no second reward claim'
);
select throws_ok(
  $sql$select public.apply_economy_reward(
    '76666666-6666-4666-8666-666666666666','daily','task-2027-01-01',date '2027-01-01',
    26,40,'{"hint":3,"shield":1}'::jsonb,
    '86666666-6666-4666-8666-666666666601','daily_task','task-2027-01-01','Daily task reward'
  )$sql$,
  '22023', null,
  'reusing an idempotency key with changed reward data is rejected'
);
select throws_ok(
  $sql$select public.apply_economy_reward(
    '76666666-6666-4666-8666-666666666666','daily','task-2027-01-01',date '2027-01-01',
    25,40,'{"hint":3}'::jsonb,
    '86666666-6666-4666-8666-666666666602','daily_task','task-2027-01-01','Daily task reward'
  )$sql$,
  '22023', null,
  'same reward cannot be claimed twice in the same period'
);
select throws_ok(
  $sql$select public.apply_economy_reward(
    '76666666-6666-4666-8666-666666666666','daily','invalid',date '2027-01-01',
    0,0,'{"hint":-1}'::jsonb,
    '86666666-6666-4666-8666-666666666603','daily_task','invalid','Invalid inventory grant'
  )$sql$,
  '22023', null,
  'negative inventory quantities are rejected before any grant'
);

select * from finish();
rollback;
