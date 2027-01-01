begin;
select plan(7);
insert into auth.users(id,email) values
 ('a9777777-7777-4777-8777-777777777777','session-events-test@example.test')
on conflict(id) do nothing;
set local role service_role;
select public.start_learning_session(
 'a9777777-7777-4777-8777-777777777777',
 'a9777777-7777-4777-8777-777777777701','story','event-story'
);
select throws_ok(
 $$select public.grant_v51_content_completion_reward(
 'a9777777-7777-4777-8777-777777777777','story','event-story',
 'a9777777-7777-4777-8777-777777777701',
 'a9777777-7777-4777-8777-777777777702')$$,
 '42501','A completed server-measured content session is required',
 'unfinished story session cannot be rewarded'
);
select is(
 (public.record_learning_session_event(
 'a9777777-7777-4777-8777-777777777777',
 'a9777777-7777-4777-8777-777777777701','story_page','page-1',0)->>'already_recorded'),
 'false',
 'server records a page event for the owned story session'
);
select is(
 (public.record_learning_session_event(
 'a9777777-7777-4777-8777-777777777777',
 'a9777777-7777-4777-8777-777777777701','story_page','page-1',0)->>'already_recorded'),
 'true',
 'repeated story page event is idempotent'
);
update public.learning_sessions set last_heartbeat_at=clock_timestamp()-interval '30 seconds'
where id='a9777777-7777-4777-8777-777777777701';
select public.heartbeat_learning_session('a9777777-7777-4777-8777-777777777777','a9777777-7777-4777-8777-777777777701');
select public.end_learning_session('a9777777-7777-4777-8777-777777777777','a9777777-7777-4777-8777-777777777701');
select is(
 (public.grant_v51_content_completion_reward(
 'a9777777-7777-4777-8777-777777777777','story','event-story',
 'a9777777-7777-4777-8777-777777777701',
 'a9777777-7777-4777-8777-777777777703')->>'xp')::integer,
 15,
 'story reward requires and accepts its recorded page event'
);
select ok(
 not has_table_privilege('authenticated','public.learning_session_events','insert'),
 'browser clients cannot mint content evidence rows'
);
select * from finish();
rollback;
