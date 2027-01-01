begin;
select plan(10);

insert into auth.users(id,email)
values ('c8555555-5555-4555-8555-555555555555','roleplay-scoring-test@example.test')
on conflict (id) do nothing;

select ok(
  not has_table_privilege('authenticated','public.roleplay_turn_evidence','insert')
  and not has_function_privilege('authenticated','public.record_v51_roleplay_turn_evidence(uuid,uuid,text,integer,integer,boolean)','execute')
  and not has_function_privilege('authenticated','public.record_v51_roleplay_hint(uuid,uuid,text,integer)','execute'),
  'browser clients cannot create or score roleplay evidence'
);

set local role service_role;

insert into public.learning_sessions(id,user_id,context_type,context_id,status,active_seconds)
values
 ('c8555555-5555-4555-8555-555555555501','c8555555-5555-4555-8555-555555555555','dialogue','immersion-air','active',0),
 ('c8555555-5555-4555-8555-555555555502','c8555555-5555-4555-8555-555555555555','dialogue','immersion-air','active',0);

select is(
  (public.record_v51_roleplay_hint(
    'c8555555-5555-4555-8555-555555555555',
    'c8555555-5555-4555-8555-555555555501','immersion-air',1
  )->>'hint_recorded'),
  'true',
  'hint usage is recorded server-side for the active turn'
);

select is(
  (public.record_v51_roleplay_turn_evidence(
    'c8555555-5555-4555-8555-555555555555',
    'c8555555-5555-4555-8555-555555555501','immersion-air',0,4,true
  )->>'already_recorded'),
  'false',
  'first verified roleplay turn is recorded'
);
select is(
  (public.record_v51_roleplay_turn_evidence(
    'c8555555-5555-4555-8555-555555555555',
    'c8555555-5555-4555-8555-555555555501','immersion-air',1,6,true
  )->>'already_recorded'),
  'false',
  'hinted second roleplay turn is recorded'
);

update public.learning_sessions set status='completed',active_seconds=30,ended_at=clock_timestamp()
where id='c8555555-5555-4555-8555-555555555501';

select is(
  (public.record_v51_roleplay_turn_evidence(
    'c8555555-5555-4555-8555-555555555555',
    'c8555555-5555-4555-8555-555555555502','immersion-air',2,5,true
  )->>'already_recorded'),
  'false',
  'roleplay evidence resumes sequentially in a new measured session'
);
select is(
  (public.record_v51_roleplay_turn_evidence(
    'c8555555-5555-4555-8555-555555555555',
    'c8555555-5555-4555-8555-555555555502','immersion-air',3,5,true
  )->>'already_recorded'),
  'false',
  'fourth roleplay turn is recorded'
);
select is(
  (public.record_v51_roleplay_turn_evidence(
    'c8555555-5555-4555-8555-555555555555',
    'c8555555-5555-4555-8555-555555555502','immersion-air',4,3,true
  )->>'already_recorded'),
  'false',
  'fifth roleplay turn is recorded'
);

update public.learning_sessions set status='completed',active_seconds=30,ended_at=clock_timestamp()
where id='c8555555-5555-4555-8555-555555555502';

select is(
  (public.grant_v51_content_completion_reward(
    'c8555555-5555-4555-8555-555555555555','dialogue','immersion-air',
    'c8555555-5555-4555-8555-555555555502','c8555555-5555-4555-8555-555555555599',5
  )->>'xp')::integer,
  56,
  'variable roleplay XP includes the v51 base and server-derived turn scores'
);
select is(
  (select coalesce(sum(amount),0)::integer from public.coin_ledger
   where user_id='c8555555-5555-4555-8555-555555555555' and source_type='dialogue'),
  14,
  'roleplay stars determine the trusted v51 coin reward'
);
select is(
  (select count(*)::integer from public.roleplay_turn_evidence
   where user_id='c8555555-5555-4555-8555-555555555555' and dialogue_id='immersion-air'),
  5,
  'roleplay turn evidence survives a paused and resumed session'
);

select * from finish();
rollback;
