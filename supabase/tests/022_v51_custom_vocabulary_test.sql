begin;
select plan(10);

insert into auth.users(id,email)
values ('c8666666-6666-4666-8666-666666666666','custom-vocabulary-test@example.test')
on conflict (id) do nothing;

select ok(
  not has_table_privilege('authenticated','public.user_custom_vocabulary','insert')
  and has_table_privilege('authenticated','public.user_custom_vocabulary','select'),
  'learners can read their own custom words but cannot write directly'
);
select ok(
  not has_function_privilege('authenticated','public.create_v51_custom_vocabulary_word(uuid,text,text,uuid,text,text)','execute'),
  'browser clients cannot execute the trusted custom vocabulary writer'
);
select ok(
  has_function_privilege('service_role','public.create_v51_custom_vocabulary_word(uuid,text,text,uuid,text,text)','execute'),
  'trusted Edge Function can create custom vocabulary'
);

set local role service_role;

select is(
  (public.create_v51_custom_vocabulary_word(
    'c8666666-6666-4666-8666-666666666666','alpha','ألفا',
    'c8666666-6666-4666-8666-666666666601'
  )->>'created'),
  'true',
  'first custom word is created'
);
select is(
  (public.create_v51_custom_vocabulary_word(
    'c8666666-6666-4666-8666-666666666666','beta','بيتا',
    'c8666666-6666-4666-8666-666666666602'
  )->>'word_count')::integer,
  2,
  'second custom word increments the server-owned count'
);
select is(
  (public.create_v51_custom_vocabulary_word(
    'c8666666-6666-4666-8666-666666666666','gamma','جاما',
    'c8666666-6666-4666-8666-666666666603'
  )->>'achievement_unlocked'),
  'true',
  'third distinct custom word unlocks cw3'
);
select is(
  (select coalesce(sum(amount),0)::integer from public.coin_ledger
    where user_id='c8666666-6666-4666-8666-666666666666'
      and source_type='achievement' and source_id='cw3'),
  10,
  'cw3 grants its ten-coin bonus once'
);
select is(
  (public.create_v51_custom_vocabulary_word(
    'c8666666-6666-4666-8666-666666666666','gamma','جاما',
    'c8666666-6666-4666-8666-666666666603'
  )->>'already_applied'),
  'true',
  'custom word operation replay is idempotent'
);
select is(
  (select count(*)::integer from public.user_custom_vocabulary
    where user_id='c8666666-6666-4666-8666-666666666666'),
  3,
  'replay does not duplicate custom vocabulary entries'
);
select is(
  (select count(*)::integer from public.coin_ledger
    where user_id='c8666666-6666-4666-8666-666666666666'
      and source_type='achievement' and source_id='cw3'),
  1,
  'custom vocabulary achievement creates one coin ledger entry'
);

select * from finish();
rollback;
