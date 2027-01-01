begin;
select plan(30);

insert into auth.users (id, email)
values
  ('31111111-1111-4111-8111-111111111111', 'lingivo-domain-a@example.test'),
  ('32222222-2222-4222-8222-222222222222', 'lingivo-domain-b@example.test')
on conflict (id) do nothing;

insert into public.reward_claims (id,user_id,reward_type,reward_id,idempotency_key)
values
  ('41111111-1111-4111-8111-111111111111','31111111-1111-4111-8111-111111111111','test','reward-a','51111111-1111-4111-8111-111111111111'),
  ('42222222-2222-4222-8222-222222222222','32222222-2222-4222-8222-222222222222','test','reward-b','52222222-2222-4222-8222-222222222222');

insert into public.account_import_batches (id,user_id,source_kind,source_fingerprint,schema_version,status)
values
  ('61111111-1111-4111-8111-111111111111','31111111-1111-4111-8111-111111111111','guest_snapshot','domain-test-a',1,'started'),
  ('62222222-2222-4222-8222-222222222222','32222222-2222-4222-8222-222222222222','guest_snapshot','domain-test-b',1,'started');

insert into public.lesson_attempts (user_id,lesson_id,content_revision,attempt_no,score,correct_count,question_count,started_at,finished_at,client_operation_id)
values
  ('31111111-1111-4111-8111-111111111111','lesson-a','v51',1,80,4,5,now()-interval '1 minute',now(),'71111111-1111-4111-8111-111111111111'),
  ('32222222-2222-4222-8222-222222222222','lesson-b','v51',1,90,9,10,now()-interval '1 minute',now(),'72222222-2222-4222-8222-222222222222');

insert into public.lesson_node_progress (user_id,node_id,content_revision,status)
values
  ('31111111-1111-4111-8111-111111111111','node-a','v51','in_progress'),
  ('32222222-2222-4222-8222-222222222222','node-b','v51','completed');

insert into public.vocabulary_learning_state (user_id,word_id,content_revision,status)
values
  ('31111111-1111-4111-8111-111111111111','word-a','v51','learning'),
  ('32222222-2222-4222-8222-222222222222','word-b','v51','known');

insert into public.vocabulary_review_state (user_id,word_id,content_revision,algorithm_version,next_review_at)
values
  ('31111111-1111-4111-8111-111111111111','word-a','v51','srs-v1',now()+interval '1 day'),
  ('32222222-2222-4222-8222-222222222222','word-b','v51','srs-v1',now()+interval '1 day');

insert into public.vocabulary_review_events (user_id,word_id,content_revision,grade,reviewed_at,algorithm_version,client_operation_id)
values
  ('31111111-1111-4111-8111-111111111111','word-a','v51',4,now(),'srs-v1','81111111-1111-4111-8111-111111111111'),
  ('32222222-2222-4222-8222-222222222222','word-b','v51',5,now(),'srs-v1','82222222-2222-4222-8222-222222222222');

insert into public.user_activity_days (user_id,local_date,time_zone,active_seconds,activity_count)
values
  ('31111111-1111-4111-8111-111111111111',current_date,'UTC',60,1),
  ('32222222-2222-4222-8222-222222222222',current_date,'UTC',120,2);

insert into public.user_streak_state (user_id,current_streak,longest_streak,last_active_date)
values
  ('31111111-1111-4111-8111-111111111111',2,2,current_date),
  ('32222222-2222-4222-8222-222222222222',4,4,current_date);

insert into public.xp_ledger (user_id,amount,reason,source_type,source_id,idempotency_key)
values
  ('31111111-1111-4111-8111-111111111111',10,'test','test','a','91111111-1111-4111-8111-111111111111'),
  ('32222222-2222-4222-8222-222222222222',20,'test','test','b','92222222-2222-4222-8222-222222222222');

insert into public.coin_ledger (user_id,amount,reason,source_type,source_id,idempotency_key)
values
  ('31111111-1111-4111-8111-111111111111',5,'test','test','a','a1111111-1111-4111-8111-111111111111'),
  ('32222222-2222-4222-8222-222222222222',7,'test','test','b','a2222222-2222-4222-8222-222222222222');

insert into public.user_inventory (user_id,item_id,quantity)
values
  ('31111111-1111-4111-8111-111111111111','item-a',1),
  ('32222222-2222-4222-8222-222222222222','item-b',2);

insert into public.user_unlocks (user_id,unlock_type,unlock_id,source_claim_id)
values
  ('31111111-1111-4111-8111-111111111111','test','unlock-a','41111111-1111-4111-8111-111111111111'),
  ('32222222-2222-4222-8222-222222222222','test','unlock-b','42222222-2222-4222-8222-222222222222');

insert into public.user_story_progress (user_id,story_id,content_revision,status)
values
  ('31111111-1111-4111-8111-111111111111','story-a','v51','in_progress'),
  ('32222222-2222-4222-8222-222222222222','story-b','v51','completed');

insert into public.user_dialogue_progress (user_id,dialogue_id,content_revision,status)
values
  ('31111111-1111-4111-8111-111111111111','dialogue-a','v51','in_progress'),
  ('32222222-2222-4222-8222-222222222222','dialogue-b','v51','completed');

insert into public.user_achievements (user_id,achievement_id,achievement_revision)
values
  ('31111111-1111-4111-8111-111111111111','achievement-a','v1'),
  ('32222222-2222-4222-8222-222222222222','achievement-b','v1');

insert into public.daily_task_progress (user_id,task_id,task_date,time_zone,status)
values
  ('31111111-1111-4111-8111-111111111111','task-a',current_date,'UTC','in_progress'),
  ('32222222-2222-4222-8222-222222222222','task-b',current_date,'UTC','completed');

insert into public.user_entitlements (user_id,entitlement_key,status,valid_from,source)
values
  ('31111111-1111-4111-8111-111111111111','test-a','pending',now(),'test'),
  ('32222222-2222-4222-8222-222222222222','test-b','pending',now(),'test');

insert into public.account_import_items (batch_id,user_id,domain,source_key,outcome)
values
  ('61111111-1111-4111-8111-111111111111','31111111-1111-4111-8111-111111111111','test','a','inserted'),
  ('62222222-2222-4222-8222-222222222222','32222222-2222-4222-8222-222222222222','test','b','inserted');

insert into public.user_operation_receipts (user_id,operation_id,operation_type,result)
values
  ('31111111-1111-4111-8111-111111111111','b1111111-1111-4111-8111-111111111111','test','{"ok":true}'),
  ('32222222-2222-4222-8222-222222222222','b2222222-2222-4222-8222-222222222222','test','{"ok":true}');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"31111111-1111-4111-8111-111111111111","role":"authenticated"}',true);

select is((select count(*)::integer from public.lesson_attempts),1,'user A sees only own lesson attempts');
select is((select count(*)::integer from public.lesson_node_progress),1,'user A sees only own lesson node progress');
select is((select count(*)::integer from public.vocabulary_learning_state),1,'user A sees only own vocabulary state');
select is((select count(*)::integer from public.vocabulary_review_state),1,'user A sees only own review state');
select is((select count(*)::integer from public.vocabulary_review_events),1,'user A sees only own review events');
select is((select count(*)::integer from public.user_activity_days),1,'user A sees only own activity days');
select is((select count(*)::integer from public.user_streak_state),1,'user A sees only own streak state');
select is((select count(*)::integer from public.xp_ledger),1,'user A sees only own XP ledger');
select is((select count(*)::integer from public.coin_ledger),1,'user A sees only own coin ledger');
select is((select count(*)::integer from public.user_inventory),1,'user A sees only own inventory');
select is((select count(*)::integer from public.reward_claims),1,'user A sees only own reward claims');
select is((select count(*)::integer from public.user_unlocks),1,'user A sees only own unlocks');
select is((select count(*)::integer from public.user_story_progress),1,'user A sees only own story progress');
select is((select count(*)::integer from public.user_dialogue_progress),1,'user A sees only own dialogue progress');
select is((select count(*)::integer from public.user_achievements),1,'user A sees only own achievements');
select is((select count(*)::integer from public.daily_task_progress),1,'user A sees only own daily task progress');
select is((select count(*)::integer from public.user_entitlements),1,'user A sees only own entitlements');
select is((select count(*)::integer from public.account_import_batches),1,'user A sees only own import batches');
select is((select count(*)::integer from public.account_import_items),1,'user A sees only own import items');
select is((select count(*)::integer from public.user_operation_receipts),1,'user A sees only own operation receipts');

select throws_ok(
  $$insert into public.lesson_attempts (user_id,lesson_id,content_revision,attempt_no,score,started_at,finished_at,client_operation_id)
    values ('32222222-2222-4222-8222-222222222222','cross','v51',1,1,now(),now(),'c1111111-1111-4111-8111-111111111111')$$,
  '42501',null,'user A cannot insert an attempt for user B'
);
select throws_ok(
  $$insert into public.lesson_node_progress (user_id,node_id,content_revision,status)
    values ('32222222-2222-4222-8222-222222222222','cross','v51','available')$$,
  '42501',null,'user A cannot insert node progress for user B'
);
select throws_ok(
  $$insert into public.vocabulary_learning_state (user_id,word_id,content_revision,status)
    values ('32222222-2222-4222-8222-222222222222','cross','v51','new')$$,
  '42501',null,'user A cannot insert vocabulary state for user B'
);
select throws_ok(
  $$insert into public.vocabulary_review_state (user_id,word_id,content_revision,algorithm_version,next_review_at)
    values ('32222222-2222-4222-8222-222222222222','cross','v51','srs-v1',now())$$,
  '42501',null,'user A cannot insert review state for user B'
);
select throws_ok(
  $$insert into public.vocabulary_review_events (user_id,word_id,content_revision,grade,reviewed_at,algorithm_version,client_operation_id)
    values ('32222222-2222-4222-8222-222222222222','cross','v51',3,now(),'srs-v1','c2222222-2222-4222-8222-222222222222')$$,
  '42501',null,'user A cannot insert review event for user B'
);
select throws_ok(
  $$insert into public.user_story_progress (user_id,story_id,content_revision,status)
    values ('32222222-2222-4222-8222-222222222222','cross','v51','in_progress')$$,
  '42501',null,'user A cannot insert story progress for user B'
);
select throws_ok(
  $$insert into public.user_dialogue_progress (user_id,dialogue_id,content_revision,status)
    values ('32222222-2222-4222-8222-222222222222','cross','v51','in_progress')$$,
  '42501',null,'user A cannot insert dialogue progress for user B'
);

update public.lesson_node_progress set status='completed'
where user_id='31111111-1111-4111-8111-111111111111' and node_id='node-a';
select is((select status from public.lesson_node_progress where node_id='node-a'),'completed','user A can update own progress');
select throws_ok(
  $$update public.lesson_node_progress set user_id='32222222-2222-4222-8222-222222222222'
    where user_id='31111111-1111-4111-8111-111111111111' and node_id='node-a'$$,
  '42501',null,'user A cannot transfer own row to user B'
);

select set_config('request.jwt.claims','{"sub":"32222222-2222-4222-8222-222222222222","role":"authenticated"}',true);
select is((select count(*)::integer from public.user_streak_state),1,'user B sees only own streak state');

select * from finish();
rollback;
