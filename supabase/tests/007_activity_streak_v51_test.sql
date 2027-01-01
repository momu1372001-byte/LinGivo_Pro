begin;
select plan(13);

insert into auth.users (id, email)
values
  ('97777777-7777-4777-8777-777777777777', 'lingivo-activity-a@example.test'),
  ('98888888-8888-4888-8888-888888888888', 'lingivo-activity-b@example.test')
on conflict (id) do nothing;

insert into public.user_preferences(user_id, time_zone)
values
  ('97777777-7777-4777-8777-777777777777', 'UTC'),
  ('98888888-8888-4888-8888-888888888888', 'UTC')
on conflict (user_id) do update set time_zone = excluded.time_zone;

select ok(
  not has_function_privilege(
    'authenticated',
    'public.record_learning_activity(uuid,text,text,uuid,integer,integer)',
    'execute'
  ),
  'browser clients cannot call the trusted activity RPC'
);
select ok(
  has_function_privilege(
    'service_role',
    'public.record_learning_activity(uuid,text,text,uuid,integer,integer)',
    'execute'
  ),
  'server service role can record verified activity'
);

set local role service_role;

select is(
  (public.record_learning_activity(
    '97777777-7777-4777-8777-777777777777','lesson_completed','lesson-1',
    'a7777777-7777-4777-8777-777777777701',120,25
  )->>'current_streak')::integer,
  1,
  'first qualifying lesson starts a one-day streak'
);
select is(
  (select activity_count from public.user_activity_days
   where user_id='97777777-7777-4777-8777-777777777777' and local_date=current_date),
  1,
  'lesson completion appears in the activity calendar'
);
select ok(
  (public.record_learning_activity(
    '97777777-7777-4777-8777-777777777777','lesson_completed','lesson-1',
    'a7777777-7777-4777-8777-777777777701',120,25
  )->>'already_applied')::boolean,
  'repeated operation is idempotent'
);
select is(
  (select count(*)::integer from public.user_operation_receipts
   where user_id='97777777-7777-4777-8777-777777777777'),
  1,
  'duplicate activity creates only one receipt'
);
select throws_ok(
  $sql$select public.record_learning_activity(
    '97777777-7777-4777-8777-777777777777','lesson_completed','lesson-1',
    'a7777777-7777-4777-8777-777777777701',120,26
  )$sql$,
  '22023', null,
  'reusing an activity operation id with changed data is rejected'
);

insert into public.user_streak_state(user_id,current_streak,longest_streak,last_active_date)
values ('97777777-7777-4777-8777-777777777777',5,8,current_date-2)
on conflict (user_id) do update set current_streak=5,longest_streak=8,last_active_date=current_date-2;
insert into public.user_inventory(user_id,item_id,quantity)
values ('97777777-7777-4777-8777-777777777777','shield',1)
on conflict (user_id,item_id) do update set quantity=1;

select is(
  (public.record_learning_activity(
    '97777777-7777-4777-8777-777777777777','review_completed','review-1',
    'a7777777-7777-4777-8777-777777777702',30,4
  )->>'current_streak')::integer,
  6,
  'one shield preserves the existing streak after a missed day'
);
select is(
  (select quantity from public.user_inventory
   where user_id='97777777-7777-4777-8777-777777777777' and item_id='shield'),
  0,
  'a shield is consumed exactly once when it protects a streak'
);
select is(
  (select activity_count from public.user_activity_days
   where user_id='97777777-7777-4777-8777-777777777777' and local_date=current_date),
  1,
  'review activity does not falsely mark a lesson day in the v51 calendar'
);

insert into public.user_streak_state(user_id,current_streak,longest_streak,last_active_date)
values ('98888888-8888-4888-8888-888888888888',4,4,current_date-2)
on conflict (user_id) do update set current_streak=4,longest_streak=4,last_active_date=current_date-2;

select is(
  (public.record_learning_activity(
    '98888888-8888-4888-8888-888888888888','review_completed','review-2',
    'a8888888-8888-4888-8888-888888888801',45,7
  )->>'current_streak')::integer,
  1,
  'a missed streak without a shield restarts at one'
);
select is(
  (select activity_count from public.user_activity_days
   where user_id='98888888-8888-4888-8888-888888888888' and local_date=current_date),
  0,
  'review-only day is stored without being counted as a lesson day'
);
select is(
  (public.record_learning_activity(
    '98888888-8888-4888-8888-888888888888','review_completed','review-3',
    'a8888888-8888-4888-8888-888888888802',15,2
  )->>'current_streak')::integer,
  1,
  'additional activity on the same local day does not increment streak twice'
);

select * from finish();
rollback;
