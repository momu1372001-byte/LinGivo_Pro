begin;

select plan(10);

insert into auth.users(id, email)
values ('77777777-7777-4777-8777-777777777777', 'lingivo-delete-cascade@example.test')
on conflict (id) do nothing;

insert into public.lesson_progress(user_id, lesson_id, percentage)
values ('77777777-7777-4777-8777-777777777777', 'delete-cascade-lesson', 50);
insert into public.user_preferences(user_id, preferences)
values ('77777777-7777-4777-8777-777777777777', '{"theme":"dark"}');
insert into public.vocabulary_favorites(user_id, word_id)
values ('77777777-7777-4777-8777-777777777777', 'delete-cascade-word');
insert into public.lesson_node_progress(user_id, node_id, content_revision, status)
values ('77777777-7777-4777-8777-777777777777', 'delete-cascade-node', 'v51', 'in_progress');
insert into public.vocabulary_learning_state(user_id, word_id, content_revision, status)
values ('77777777-7777-4777-8777-777777777777', 'delete-cascade-vocab', 'v51', 'learning');
insert into public.user_story_progress(user_id, story_id, content_revision, status)
values ('77777777-7777-4777-8777-777777777777', 'delete-cascade-story', 'v51', 'in_progress');
insert into public.user_dialogue_progress(user_id, dialogue_id, content_revision, status)
values ('77777777-7777-4777-8777-777777777777', 'delete-cascade-dialogue', 'v51', 'in_progress');
insert into public.user_activity_days(user_id, local_date, time_zone, activity_count)
values ('77777777-7777-4777-8777-777777777777', current_date, 'UTC', 1);

select is((select count(*)::integer from public.profiles where id='77777777-7777-4777-8777-777777777777'), 1, 'auth user has profile before deletion');
select is((select count(*)::integer from public.lesson_progress where user_id='77777777-7777-4777-8777-777777777777'), 1, 'lesson progress fixture exists before deletion');

delete from auth.users where id='77777777-7777-4777-8777-777777777777';

select is((select count(*)::integer from public.profiles where id='77777777-7777-4777-8777-777777777777'), 0, 'account deletion cascades profile');
select is((select count(*)::integer from public.lesson_progress where user_id='77777777-7777-4777-8777-777777777777'), 0, 'account deletion cascades lesson progress');
select is((select count(*)::integer from public.user_preferences where user_id='77777777-7777-4777-8777-777777777777'), 0, 'account deletion cascades preferences');
select is((select count(*)::integer from public.vocabulary_favorites where user_id='77777777-7777-4777-8777-777777777777'), 0, 'account deletion cascades vocabulary favorites');
select is((select count(*)::integer from public.lesson_node_progress where user_id='77777777-7777-4777-8777-777777777777'), 0, 'account deletion cascades lesson node progress');
select is((select count(*)::integer from public.vocabulary_learning_state where user_id='77777777-7777-4777-8777-777777777777'), 0, 'account deletion cascades vocabulary learning state');
select is((select count(*)::integer from public.user_story_progress where user_id='77777777-7777-4777-8777-777777777777'), 0, 'account deletion cascades story progress');
select is((select count(*)::integer from public.user_dialogue_progress where user_id='77777777-7777-4777-8777-777777777777'), 0, 'account deletion cascades dialogue progress');
select is((select count(*)::integer from public.user_activity_days where user_id='77777777-7777-4777-8777-777777777777'), 0, 'account deletion cascades activity history');

select * from finish();
rollback;
