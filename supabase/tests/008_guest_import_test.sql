begin;
select plan(31);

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
select ok(not has_table_privilege('authenticated','public.user_content_favorites','insert'), 'content favorites are not directly writable by browser clients');
select ok(not has_table_privilege('authenticated','public.user_custom_vocabulary','insert'), 'custom vocabulary imports cannot bypass the validated import RPC');

set local role authenticated;
select set_config('request.jwt.claim.sub','a1111111-1111-4111-8111-111111111111',true);

select is(
  public.import_guest_snapshot(
    repeat('a',64),1,
    '[
      {"domain":"profile","source_key":"profile","payload":{"display_name":"Guest Learner"}},
      {"domain":"preferences","source_key":"preferences","payload":{"preferences":{"theme":"dark","goal":50},"ui_locale":"ar","time_zone":"Africa/Cairo"}},
      {"domain":"lesson_progress","source_key":"lesson-1","payload":{"percentage":70,"completed_at":"2027-01-01T10:00:00Z"}},
      {"domain":"lesson_node_progress","source_key":"v51-path-node-00","payload":{"content_revision":"v51","status":"completed","stars":2}},
      {"domain":"lesson_node_progress","source_key":"v51-path-node-74","payload":{"content_revision":"v51","status":"completed","stars":3}},
      {"domain":"favorite","source_key":"word-1","payload":{}},
      {"domain":"story_progress","source_key":"s1","payload":{"content_revision":"v51","status":"in_progress","last_position":4}},
      {"domain":"dialogue_progress","source_key":"d1","payload":{"content_revision":"v51","status":"completed","completion_count":1}},
      {"domain":"content_favorite","source_key":"s1","payload":{"content_type":"story","content_revision":"v51"}},
      {"domain":"content_favorite","source_key":"d1","payload":{"content_type":"dialogue","content_revision":"v51"}},
      {"domain":"vocabulary_learning","source_key":"v51-word-hello","payload":{"content_revision":"v51","status":"known"}},
      {"domain":"legacy_srs_snapshot","source_key":"v51-word-hello","payload":{"legacy_algorithm":"he-plus-box-v1","box":3,"due_at":"2027-01-03T10:00:00Z"}},
      {"domain":"custom_vocabulary","source_key":"custom:myword","payload":{"english":"MyWord","translation":"كلمتي","emoji":"📝","ipa":""}}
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
select is((select stars from public.lesson_node_progress where user_id=auth.uid() and node_id='v51-path-node-00' and content_revision='v51'),2::smallint,'legacy first path node maps to its stable v51 node ID and stars');
select is((select stars from public.lesson_node_progress where user_id=auth.uid() and node_id='v51-path-node-74' and content_revision='v51'),3::smallint,'legacy final path node is preserved at the 75-node boundary');
select is((select count(*)::integer from public.vocabulary_favorites where user_id=auth.uid()),1,'favorite is imported');
select is((select last_position from public.user_story_progress where user_id=auth.uid() and story_id='s1'),4,'story progress is imported');
select is((select status from public.user_dialogue_progress where user_id=auth.uid() and dialogue_id='d1'),'completed','legacy dialogue completion maps to the exact v51 dialogue id');
select is((select status from public.vocabulary_learning_state where user_id=auth.uid() and word_id='v51-word-hello' and content_revision='v51'),'known','legacy learned words map through the v51 dictionary id');
select is((select translation from public.user_custom_vocabulary where user_id=auth.uid() and word_key='custom:myword'),'كلمتي','guest-created custom vocabulary is preserved separately from fixed content');
select is((select count(*)::integer from public.user_content_favorites where user_id=auth.uid()),2,'story and dialogue favorites are imported into the typed content favorites table');
select is((select outcome from public.account_import_items where user_id=auth.uid() and domain='legacy_srs_snapshot' and source_key='v51-word-hello'),'skipped','legacy PLUS SRS is preserved but not activated as v51 review state');
select is((select reason_code from public.account_import_items where user_id=auth.uid() and domain='legacy_srs_snapshot' and source_key='v51-word-hello'),'legacy_srs_algorithm_not_compatible','legacy SRS incompatibility is explicitly recorded');
select is((select count(*)::integer from public.vocabulary_review_state where user_id=auth.uid() and word_id='v51-word-hello'),0,'legacy SRS does not overwrite or fabricate a v51 review schedule');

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
set local role authenticated;
select set_config('request.jwt.claim.sub','b2222222-2222-4222-8222-222222222222',true);
select is((select count(*)::integer from public.user_content_favorites),0,'second user cannot read the first user content favorites');
select is((select count(*)::integer from public.user_custom_vocabulary),0,'second user cannot read the first user custom vocabulary');

select * from finish();
rollback;
