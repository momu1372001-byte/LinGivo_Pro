begin;
select plan(8);
insert into auth.users(id,email) values
 ('b7777777-7777-4777-8777-777777777777','learning-session-a@example.test')
on conflict (id) do nothing;
insert into public.user_preferences(user_id,time_zone)
values ('b7777777-7777-4777-8777-777777777777','UTC')
on conflict (user_id) do update set time_zone='UTC';

select ok(not has_function_privilege('authenticated','public.start_learning_session(uuid,uuid,text,text)','execute'),
  'browser clients cannot create trusted session rows directly');
select ok(not has_function_privilege('authenticated','public.heartbeat_learning_session(uuid,uuid)','execute'),
  'browser clients cannot advance trusted session clocks');
select ok(not has_function_privilege('authenticated','public.end_learning_session(uuid,uuid)','execute'),
  'browser clients cannot write session completion timestamps');

set local role service_role;
select is(
  public.start_learning_session(
    'b7777777-7777-4777-8777-777777777777',
    'b7777777-7777-4777-8777-777777777701','lesson','v51-lesson-01'
  )->>'status',
  'active',
  'server starts an authenticated lesson session'
);
select is(
  (public.heartbeat_learning_session(
    'b7777777-7777-4777-8777-777777777777',
    'b7777777-7777-4777-8777-777777777701'
  )->>'active_seconds_delta')::integer,
  0,
  'an immediate heartbeat cannot manufacture study time'
);
update public.learning_sessions
set last_heartbeat_at=clock_timestamp()-interval '30 seconds'
where id='b7777777-7777-4777-8777-777777777701';
select is(
  (public.heartbeat_learning_session(
    'b7777777-7777-4777-8777-777777777777',
    'b7777777-7777-4777-8777-777777777701'
  )->>'active_seconds_delta')::integer,
  30,
  'server elapsed time between valid heartbeats is accumulated'
);
select is(
  (select active_seconds from public.user_activity_days
   where user_id='b7777777-7777-4777-8777-777777777777' and local_date=current_date),
  30,
  'measured learning seconds feed the daily activity ledger'
);
select is(
  public.end_learning_session(
    'b7777777-7777-4777-8777-777777777777',
    'b7777777-7777-4777-8777-777777777701'
  )->>'status',
  'completed',
  'session can be closed by the trusted server'
);
select * from finish();
rollback;
