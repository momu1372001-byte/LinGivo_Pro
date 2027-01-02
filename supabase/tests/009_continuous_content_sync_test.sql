begin;
select plan(20);

insert into auth.users(id,email) values
 ('c3333333-3333-4333-8333-333333333333','continuous-sync-a@example.test'),
 ('d4444444-4444-4444-8444-444444444444','continuous-sync-b@example.test')
on conflict (id) do nothing;

select ok(has_function_privilege('authenticated','public.set_user_content_favorite(text,text,text,boolean)','execute'),
  'authenticated learners can use the scoped content-favorite RPC');
select ok(not has_function_privilege('anon','public.set_user_content_favorite(text,text,text,boolean)','execute'),
  'anonymous users cannot mutate content favorites');
select ok(has_function_privilege('authenticated','public.upsert_user_custom_vocabulary(text,text,text,text,text)','execute'),
  'authenticated learners can use the scoped custom-vocabulary RPC');
select ok(not has_function_privilege('anon','public.upsert_user_custom_vocabulary(text,text,text,text,text)','execute'),
  'anonymous users cannot mutate custom vocabulary');
select ok(not has_table_privilege('authenticated','public.user_content_favorites','insert'),
  'direct content-favorite table writes remain revoked');
select ok(not has_table_privilege('authenticated','public.user_custom_vocabulary','insert'),
  'direct custom-vocabulary table writes remain revoked');

set local role authenticated;
select set_config('request.jwt.claim.sub','c3333333-3333-4333-8333-333333333333',true);

select is(public.set_user_content_favorite('story','s1','v51',true),true,
  'learner can add an owned story favorite');
select is((select count(*)::integer from public.user_content_favorites
  where user_id=auth.uid() and content_type='story' and content_id='s1'),1,
  'favorite insertion is idempotent');
select is(public.set_user_content_favorite('story','s1','v51',false),true,
  'learner can remove an owned story favorite');
select is((select count(*)::integer from public.user_content_favorites
  where user_id=auth.uid() and content_type='story' and content_id='s1'),0,
  'favorite removal is persisted');

select is(public.upsert_user_custom_vocabulary('custom:hello-world','Hello-World','مرحبا','👋','/həˈloʊ/')->>'translation',
  'مرحبا','custom vocabulary is upserted under the authenticated owner');
select throws_ok(
  $$select public.upsert_user_custom_vocabulary('custom:forged','Actual','ترجمة',null,null)$$,
  '22023', null, 'custom vocabulary key must match normalized English text'
);

insert into public.user_story_progress(user_id,story_id,content_revision,status,last_position)
values (auth.uid(),'s2','v51','completed',7)
on conflict (user_id,story_id,content_revision) do update set status=excluded.status,last_position=excluded.last_position;
update public.user_story_progress set status='in_progress',last_position=2
where user_id='c3333333-3333-4333-8333-333333333333' and story_id='s2' and content_revision='v51';
select is((select status from public.user_story_progress where user_id='c3333333-3333-4333-8333-333333333333' and story_id='s2'),'completed',
  'story completion cannot be downgraded by a stale device');
select is((select last_position from public.user_story_progress where user_id='c3333333-3333-4333-8333-333333333333' and story_id='s2'),7,
  'story position never moves backwards during synchronization');

insert into public.user_dialogue_progress(user_id,dialogue_id,content_revision,status,best_score,completion_count)
values (auth.uid(),'d1','v51','completed',80,3)
on conflict (user_id,dialogue_id,content_revision) do update
set status=excluded.status,best_score=excluded.best_score,completion_count=excluded.completion_count;
update public.user_dialogue_progress
set status='in_progress',best_score=10,completion_count=1
where user_id='c3333333-3333-4333-8333-333333333333' and dialogue_id='d1' and content_revision='v51';
select is((select status from public.user_dialogue_progress where user_id='c3333333-3333-4333-8333-333333333333' and dialogue_id='d1'),'completed',
  'dialogue completion cannot be downgraded by a stale device');
select is((select best_score from public.user_dialogue_progress where user_id='c3333333-3333-4333-8333-333333333333' and dialogue_id='d1'),80::numeric,
  'dialogue best score never decreases during synchronization');
select is((select completion_count from public.user_dialogue_progress where user_id='c3333333-3333-4333-8333-333333333333' and dialogue_id='d1'),3,
  'dialogue completion count never decreases during synchronization');
select is(public.delete_user_custom_vocabulary('custom:hello-world'),true,
  'learner can delete their own custom vocabulary item');
select is((select count(*)::integer from public.user_custom_vocabulary
  where user_id=auth.uid() and word_key='custom:hello-world'),0,
  'custom vocabulary deletion is persisted');

reset role;
select is((select count(*)::integer from public.user_custom_vocabulary
  where user_id='d4444444-4444-4444-8444-444444444444'),0,
  'custom vocabulary is not written into another learner account');
rollback;
