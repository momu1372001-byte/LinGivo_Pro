-- Continuous authenticated sync for story/dialogue favourites and user-created vocabulary.
-- Additive only: existing local storage and legacy import paths remain intact.

create or replace function public.set_user_content_favorite(
  p_content_type text,
  p_content_id text,
  p_content_revision text,
  p_is_favorite boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $lingivo_content_favorite$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_content_type is null or p_content_type not in ('story', 'dialogue')
    or nullif(pg_catalog.btrim(p_content_id), '') is null
    or pg_catalog.length(p_content_id) > 200
    or p_content_revision is distinct from 'v51'
    or p_is_favorite is null then
    raise exception 'Invalid content favorite payload' using errcode = '22023';
  end if;

  if p_is_favorite then
    insert into public.user_content_favorites(user_id, content_type, content_id, content_revision)
    values (v_user_id, p_content_type, p_content_id, p_content_revision)
    on conflict (user_id, content_type, content_id, content_revision) do nothing;
  else
    delete from public.user_content_favorites
    where user_id = v_user_id
      and content_type = p_content_type
      and content_id = p_content_id
      and content_revision = p_content_revision;
  end if;
  return true;
end;
$lingivo_content_favorite$;

revoke all on function public.set_user_content_favorite(text, text, text, boolean) from public, anon;
grant execute on function public.set_user_content_favorite(text, text, text, boolean) to authenticated;

create or replace function public.upsert_user_custom_vocabulary(
  p_word_key text,
  p_english text,
  p_translation text,
  p_emoji text default null,
  p_ipa text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_custom_vocabulary$
declare
  v_user_id uuid := auth.uid();
  v_key text;
  v_row public.user_custom_vocabulary%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  v_key := 'custom:' || pg_catalog.lower(pg_catalog.btrim(coalesce(p_english, '')));
  if p_word_key is distinct from v_key
    or pg_catalog.length(pg_catalog.btrim(coalesce(p_english, ''))) not between 1 and 100
    or pg_catalog.length(pg_catalog.btrim(coalesce(p_translation, ''))) not between 1 and 200
    or pg_catalog.length(coalesce(p_emoji, '')) > 32
    or pg_catalog.length(coalesce(p_ipa, '')) > 120 then
    raise exception 'Invalid custom vocabulary payload' using errcode = '22023';
  end if;

  insert into public.user_custom_vocabulary(user_id, word_key, english, translation, emoji, ipa)
  values (v_user_id, v_key, pg_catalog.btrim(p_english), pg_catalog.btrim(p_translation),
    nullif(p_emoji, ''), nullif(p_ipa, ''))
  on conflict (user_id, word_key) do update set
    english = excluded.english,
    translation = excluded.translation,
    emoji = excluded.emoji,
    ipa = excluded.ipa
  returning * into v_row;

  return pg_catalog.jsonb_build_object(
    'word_key', v_row.word_key,
    'english', v_row.english,
    'translation', v_row.translation,
    'emoji', v_row.emoji,
    'ipa', v_row.ipa,
    'created_at', v_row.created_at
  );
end;
$lingivo_custom_vocabulary$;

revoke all on function public.upsert_user_custom_vocabulary(text, text, text, text, text) from public, anon;
grant execute on function public.upsert_user_custom_vocabulary(text, text, text, text, text) to authenticated;

create or replace function public.delete_user_custom_vocabulary(p_word_key text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $lingivo_custom_vocabulary_delete$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_word_key is null or p_word_key !~ '^custom:.{1,100}$' then
    raise exception 'Invalid custom vocabulary key' using errcode = '22023';
  end if;
  delete from public.user_custom_vocabulary
  where user_id = v_user_id and word_key = p_word_key;
  return true;
end;
$lingivo_custom_vocabulary_delete$;

revoke all on function public.delete_user_custom_vocabulary(text) from public, anon;
grant execute on function public.delete_user_custom_vocabulary(text) to authenticated;

-- Preserve monotonic learner progress when multiple devices synchronize concurrently.
create or replace function public.preserve_content_progress()
returns trigger
language plpgsql
set search_path = ''
as $lingivo_progress$
begin
  if tg_table_name = 'user_story_progress' then
    if old.status = 'completed' or new.status = 'completed' then
      new.status := 'completed';
    end if;
    new.last_position := greatest(old.last_position, new.last_position);
    new.completed_at := coalesce(old.completed_at, new.completed_at);
  elsif tg_table_name = 'user_dialogue_progress' then
    if old.status = 'completed' or new.status = 'completed' then
      new.status := 'completed';
    end if;
    new.best_score := greatest(coalesce(old.best_score, 0), coalesce(new.best_score, 0));
    new.completion_count := greatest(old.completion_count, new.completion_count);
    new.completed_at := coalesce(old.completed_at, new.completed_at);
  end if;
  return new;
end;
$lingivo_progress$;

drop trigger if exists user_story_progress_preserve_monotonic on public.user_story_progress;
create trigger user_story_progress_preserve_monotonic
  before update on public.user_story_progress
  for each row execute function public.preserve_content_progress();
drop trigger if exists user_dialogue_progress_preserve_monotonic on public.user_dialogue_progress;
create trigger user_dialogue_progress_preserve_monotonic
  before update on public.user_dialogue_progress
  for each row execute function public.preserve_content_progress();
