begin;
select plan(19);

insert into auth.users(id,email) values
 ('a1111111-1111-4111-8111-111111111111','guest-import-a@example.test'),
 ('b2222222-2222-4222-8222-222222222222','guest-import-b@example.test')
on conflict (id) do nothing;

insert into public.user_preferences(user_id,preferences,time_zone,ui_locale)
values ('a1111111-1111-4111-8111-111111111111','{"theme":"light","existingOnly":true}'::jsonb,'Europe/Paris','en')
on conflict (user_id) do update set preferences=excluded.preferences,time_zone=excluded.time_zone,ui_locale=excluded.ui_locale;
insert into public.lesson_progress(user_id,lesson_id,percentage,completed_at)
values ('a1111111-1111-4111-8111-111111111111','lesson-1',85,'2027-01-01T11:00:00Z')
on conflict (user_id,lesson_id) do update set percentage=excluded.percentage,completed_at=excluded.completed_at;

select ok(
  has_function_privilege('authenticated','public.import_guest_snapshot(text,integer,jsonb,boolean)','execute'),
  'authenticated users can import their own guest snapshot'
);
select ok(
  not has_function_privilege('anon','public.import_guest_snapshot(text,integer,jsonb,boolean)','execute'),
  'anonymous users cannot import snapshots'
);

set local role authenticated;
select set_config('request.jwt.claim.sub','a1111111-1111-4111-8111-111111111111',true);

select is(
  public.import_guest_snapshot(
    repeat('a',64),1,
    '[
      {"domain":"profile","source_key":"profile","payload":{"display_name":"Guest Learner"}},
      {"domain":"preferences","source_key":"preferences","payload":{"preferences":{"theme":"dark","goal":50},"ui_locale":"ar","time_zone":"Africa/Cairo"}},
      {"domain":"lesson_progress","source_key":"lesson-1","payload":{"percentage":70,"completed_at":"2027-01-01T10:00:00Z"}},
      {"domain":"favorite","source_key":"word-1","payload":{}},
      {"domain":"story_progress","source_key":"story-1","payload":{"content_revision":"v51","status":"in_progress","last_position":4}},
      {"domain":"dialogue_progress","source_key":"dialogue-1","payload":{"content_revision":"v51","status":"completed","best_score":90,"completion_count":1}}
    ]'::jsonb,
    false
  )->>'status',
  'started',
  'a first chunk creates a resumable started batch'
);
select is((select display_name from public.profiles where id=auth.uid()),'Guest Learner','profile data is imported');
select is((select time_zone from public.user_preferences where user_id=auth.uid()),'Europe/Paris','existing account timezone is preserved over guest settings');
select is((select ui_locale from public.user_preferences where user_id=auth.uid()),'en','existing account locale is preserved over guest settings');
select is((select preferences->>'theme' from public.user_preferences where user_id=auth.uid()),'light','existing account preference values win conflicts');
select is((select percentage from public.lesson_progress where user_id=auth.uid() and lesson_id='lesson-1'),85,'lesson progress merge never reduces existing account progress');
select is((select count(*)::integer from public.vocabulary_favorites where user_id=auth.uid()),1,'favorite is imported');
select is((select last_position from public.user_story_progress where user_id=auth.uid() and story_id='story-1'),4,'story progress is imported');
select is((select best_score from public.user_dialogue_progress where user_id=auth.uid() and dialogue_id='dialogue-1'),90::numeric,'dialogue progress is imported');

select is(
  public.import_guest_snapshot(
    repeat('a',64),1,
    '[{"domain":"favorite","source_key":"word-1","payload":{}}]'::jsonb,
    false
  )->>'items_replayed',
  '1',
  'replaying an identical item is idempotent'
);
select throws_ok(
  $$select public.import_guest_snapshot(repeat('a',64),1,'[{"domain":"favorite","source_key":"word-1","payload":{"changed":true}}]'::jsonb,false)$$,
  '22023', null,
  'reusing an item key with changed data is rejected'
);
select throws_ok(
  $$select public.import_guest_snapshot(repeat('a',64),1,'[{"domain":"xp_ledger","source_key":"xp","payload":{"amount":999999}}]'::jsonb,false)$$,
  '22023', null,
  'unsupported and untrusted economy data is rejected'
);

select is(
  public.import_guest_snapshot(
    repeat('a',64),1,
    '[{"domain":"favorite","source_key":"word-2","payload":{}}]'::jsonb,
    true
  )->>'status',
  'applied',
  'a final chunk marks the batch applied'
);
select throws_ok(
  $$select public.import_guest_snapshot(repeat('a',64),1,'[{"domain":"favorite","source_key":"word-3","payload":{}}]'::jsonb,false)$$,
  '22023', null,
  'new items cannot be appended after finalization'
);

select set_config('request.jwt.claim.sub','b2222222-2222-4222-8222-222222222222',true);
select is(
  (public.import_guest_snapshot(
    repeat('a',64),1,
    '[{"domain":"favorite","source_key":"word-1","payload":{}}]'::jsonb,
    true
  )->>'items_recorded_total')::integer,
  1,
  'the same fingerprint is isolated to a different account'
);
reset role;
select is((select count(*)::integer from public.vocabulary_favorites where user_id='b2222222-2222-4222-8222-222222222222'),1,'second user receives only its own import');
select is((select count(*)::integer from public.vocabulary_favorites where user_id='a1111111-1111-4111-8111-111111111111'),2,'first user data remains isolated');

select * from finish();
rollback;
