begin;
select plan(54);

insert into auth.users (id, email)
values
  ('11111111-1111-4111-8111-111111111111', 'lingivo-domain-a@example.test'),
  ('22222222-2222-4222-8222-222222222222', 'lingivo-domain-b@example.test')
on conflict (id) do nothing;


insert into public.lesson_attempts(user_id,lesson_id,content_revision,attempt_no,score,started_at,finished_at,client_operation_id) values ('11111111-1111-4111-8111-111111111111','lesson-a','v1',1,80,now(),now(),'a0000000-0000-4000-8000-000000000001');
insert into public.lesson_node_progress(user_id,node_id,content_revision,status) values ('11111111-1111-4111-8111-111111111111','node-a','v1','in_progress');
insert into public.vocabulary_learning_state(user_id,word_id,content_revision,status) values ('11111111-1111-4111-8111-111111111111','word-a','v1','learning');
insert into public.vocabulary_review_state(user_id,word_id,content_revision,algorithm_version,next_review_at) values ('11111111-1111-4111-8111-111111111111','review-a','v1','sm2-v1',now());
insert into public.vocabulary_review_events(user_id,word_id,content_revision,grade,reviewed_at,algorithm_version,client_operation_id) values ('11111111-1111-4111-8111-111111111111','review-a','v1',3,now(),'sm2-v1','a0000000-0000-4000-8000-000000000002');
insert into public.user_activity_days(user_id,local_date,time_zone,activity_count) values ('11111111-1111-4111-8111-111111111111',current_date,'UTC',1);
insert into public.xp_ledger(user_id,amount,reason,source_type,source_id,idempotency_key) values ('11111111-1111-4111-8111-111111111111',10,'test','lesson','lesson-a','a0000000-0000-4000-8000-000000000003');
insert into public.coin_ledger(user_id,amount,reason,source_type,source_id,idempotency_key) values ('11111111-1111-4111-8111-111111111111',2,'test','lesson','lesson-a','a0000000-0000-4000-8000-000000000004');
insert into public.user_inventory(user_id,item_id,quantity) values ('11111111-1111-4111-8111-111111111111','item-a',1);
insert into public.reward_claims(user_id,reward_type,reward_id,idempotency_key) values ('11111111-1111-4111-8111-111111111111','test','reward-a','a0000000-0000-4000-8000-000000000005');
insert into public.user_story_progress(user_id,story_id,content_revision,status) values ('11111111-1111-4111-8111-111111111111','story-a','v1','in_progress');
insert into public.user_dialogue_progress(user_id,dialogue_id,content_revision,status) values ('11111111-1111-4111-8111-111111111111','dialogue-a','v1','in_progress');
insert into public.user_achievements(user_id,achievement_id,achievement_revision) values ('11111111-1111-4111-8111-111111111111','achievement-a','v1');
insert into public.daily_task_progress(user_id,task_id,task_date,time_zone,status) values ('11111111-1111-4111-8111-111111111111','task-a',current_date,'UTC','in_progress');
insert into public.user_entitlements(user_id,entitlement_key,status,valid_from,source) values ('11111111-1111-4111-8111-111111111111','test-a','active',now(),'test');
insert into public.account_import_batches(id,user_id,source_kind,source_fingerprint,schema_version,status) values ('a0000000-0000-4000-8000-000000000006','11111111-1111-4111-8111-111111111111','guest_snapshot','fingerprint-a',1,'started');
insert into public.account_import_items(batch_id,user_id,domain,source_key,outcome) values ('a0000000-0000-4000-8000-000000000006','11111111-1111-4111-8111-111111111111','vocabulary','key-a','inserted');
insert into public.user_operation_receipts(user_id,operation_id,operation_type,result) values ('11111111-1111-4111-8111-111111111111','a0000000-0000-4000-8000-000000000007','test','{"ok":true}');

insert into public.lesson_attempts(user_id,lesson_id,content_revision,attempt_no,score,started_at,finished_at,client_operation_id) values ('22222222-2222-4222-8222-222222222222','lesson-b','v1',1,80,now(),now(),'b0000000-0000-4000-8000-000000000001');
insert into public.lesson_node_progress(user_id,node_id,content_revision,status) values ('22222222-2222-4222-8222-222222222222','node-b','v1','in_progress');
insert into public.vocabulary_learning_state(user_id,word_id,content_revision,status) values ('22222222-2222-4222-8222-222222222222','word-b','v1','learning');
insert into public.vocabulary_review_state(user_id,word_id,content_revision,algorithm_version,next_review_at) values ('22222222-2222-4222-8222-222222222222','review-b','v1','sm2-v1',now());
insert into public.vocabulary_review_events(user_id,word_id,content_revision,grade,reviewed_at,algorithm_version,client_operation_id) values ('22222222-2222-4222-8222-222222222222','review-b','v1',3,now(),'sm2-v1','b0000000-0000-4000-8000-000000000002');
insert into public.user_activity_days(user_id,local_date,time_zone,activity_count) values ('22222222-2222-4222-8222-222222222222',current_date,'UTC',1);
insert into public.xp_ledger(user_id,amount,reason,source_type,source_id,idempotency_key) values ('22222222-2222-4222-8222-222222222222',10,'test','lesson','lesson-b','b0000000-0000-4000-8000-000000000003');
insert into public.coin_ledger(user_id,amount,reason,source_type,source_id,idempotency_key) values ('22222222-2222-4222-8222-222222222222',2,'test','lesson','lesson-b','b0000000-0000-4000-8000-000000000004');
insert into public.user_inventory(user_id,item_id,quantity) values ('22222222-2222-4222-8222-222222222222','item-b',1);
insert into public.reward_claims(user_id,reward_type,reward_id,idempotency_key) values ('22222222-2222-4222-8222-222222222222','test','reward-b','b0000000-0000-4000-8000-000000000005');
insert into public.user_story_progress(user_id,story_id,content_revision,status) values ('22222222-2222-4222-8222-222222222222','story-b','v1','in_progress');
insert into public.user_dialogue_progress(user_id,dialogue_id,content_revision,status) values ('22222222-2222-4222-8222-222222222222','dialogue-b','v1','in_progress');
insert into public.user_achievements(user_id,achievement_id,achievement_revision) values ('22222222-2222-4222-8222-222222222222','achievement-b','v1');
insert into public.daily_task_progress(user_id,task_id,task_date,time_zone,status) values ('22222222-2222-4222-8222-222222222222','task-b',current_date,'UTC','in_progress');
insert into public.user_entitlements(user_id,entitlement_key,status,valid_from,source) values ('22222222-2222-4222-8222-222222222222','test-b','active',now(),'test');
insert into public.account_import_batches(id,user_id,source_kind,source_fingerprint,schema_version,status) values ('b0000000-0000-4000-8000-000000000006','22222222-2222-4222-8222-222222222222','guest_snapshot','fingerprint-b',1,'started');
insert into public.account_import_items(batch_id,user_id,domain,source_key,outcome) values ('b0000000-0000-4000-8000-000000000006','22222222-2222-4222-8222-222222222222','vocabulary','key-b','inserted');
insert into public.user_operation_receipts(user_id,operation_id,operation_type,result) values ('22222222-2222-4222-8222-222222222222','b0000000-0000-4000-8000-000000000007','test','{"ok":true}');

-- Confirm the two users have independent fixtures before applying RLS.
select is((select count(*)::integer from public.lesson_attempts), 2, 'fixtures exist for both users');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":'11111111-1111-4111-8111-111111111111',"role":"authenticated"}',true);
select is((select count(*)::integer from public.lesson_attempts), 1, 'user A sees only own lesson_attempts row');
select is((select count(*)::integer from public.lesson_node_progress), 1, 'user A sees only own lesson_node_progress row');
select is((select count(*)::integer from public.vocabulary_learning_state), 1, 'user A sees only own vocabulary_learning_state row');
select is((select count(*)::integer from public.vocabulary_review_state), 1, 'user A sees only own vocabulary_review_state row');
select is((select count(*)::integer from public.vocabulary_review_events), 1, 'user A sees only own vocabulary_review_events row');
select is((select count(*)::integer from public.user_activity_days), 1, 'user A sees only own user_activity_days row');
select is((select count(*)::integer from public.xp_ledger), 1, 'user A sees only own xp_ledger row');
select is((select count(*)::integer from public.coin_ledger), 1, 'user A sees only own coin_ledger row');
select is((select count(*)::integer from public.user_inventory), 1, 'user A sees only own user_inventory row');
select is((select count(*)::integer from public.reward_claims), 1, 'user A sees only own reward_claims row');
select is((select count(*)::integer from public.user_unlocks), 1, 'user A sees only own user_unlocks row');
select is((select count(*)::integer from public.user_story_progress), 1, 'user A sees only own user_story_progress row');
select is((select count(*)::integer from public.user_dialogue_progress), 1, 'user A sees only own user_dialogue_progress row');
select is((select count(*)::integer from public.user_achievements), 1, 'user A sees only own user_achievements row');
select is((select count(*)::integer from public.daily_task_progress), 1, 'user A sees only own daily_task_progress row');
select is((select count(*)::integer from public.user_entitlements), 1, 'user A sees only own user_entitlements row');
select is((select count(*)::integer from public.account_import_batches), 1, 'user A sees only own account_import_batches row');
select is((select count(*)::integer from public.account_import_items), 1, 'user A sees only own account_import_items row');
select is((select count(*)::integer from public.user_operation_receipts), 1, 'user A sees only own user_operation_receipts row');

select set_config('request.jwt.claims','{"sub":'22222222-2222-4222-8222-222222222222',"role":"authenticated"}',true);
select is((select count(*)::integer from public.lesson_attempts), 1, 'user B sees only own lesson_attempts row');
select is((select count(*)::integer from public.lesson_node_progress), 1, 'user B sees only own lesson_node_progress row');
select is((select count(*)::integer from public.vocabulary_learning_state), 1, 'user B sees only own vocabulary_learning_state row');
select is((select count(*)::integer from public.vocabulary_review_state), 1, 'user B sees only own vocabulary_review_state row');
select is((select count(*)::integer from public.vocabulary_review_events), 1, 'user B sees only own vocabulary_review_events row');
select is((select count(*)::integer from public.user_activity_days), 1, 'user B sees only own user_activity_days row');
select is((select count(*)::integer from public.xp_ledger), 1, 'user B sees only own xp_ledger row');
select is((select count(*)::integer from public.coin_ledger), 1, 'user B sees only own coin_ledger row');
select is((select count(*)::integer from public.user_inventory), 1, 'user B sees only own user_inventory row');
select is((select count(*)::integer from public.reward_claims), 1, 'user B sees only own reward_claims row');
select is((select count(*)::integer from public.user_unlocks), 1, 'user B sees only own user_unlocks row');
select is((select count(*)::integer from public.user_story_progress), 1, 'user B sees only own user_story_progress row');
select is((select count(*)::integer from public.user_dialogue_progress), 1, 'user B sees only own user_dialogue_progress row');
select is((select count(*)::integer from public.user_achievements), 1, 'user B sees only own user_achievements row');
select is((select count(*)::integer from public.daily_task_progress), 1, 'user B sees only own daily_task_progress row');
select is((select count(*)::integer from public.user_entitlements), 1, 'user B sees only own user_entitlements row');
select is((select count(*)::integer from public.account_import_batches), 1, 'user B sees only own account_import_batches row');
select is((select count(*)::integer from public.account_import_items), 1, 'user B sees only own account_import_items row');
select is((select count(*)::integer from public.user_operation_receipts), 1, 'user B sees only own user_operation_receipts row');

select * from finish();
rollback;
