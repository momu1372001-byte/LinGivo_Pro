-- Resumable, idempotent import of safe guest-owned learning data.
-- Legacy XP/coins/streak/inventory/entitlements are intentionally excluded:
-- browser snapshots are not proof of reward provenance.
alter table public.account_import_items
  add column if not exists payload jsonb not null default '{}'::jsonb
    check (jsonb_typeof(payload) = 'object');

-- Preserve story/dialogue favourites without overloading vocabulary favourites.
create table if not exists public.user_content_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  content_type text not null check (content_type in ('story','dialogue')),
  content_id text not null,
  content_revision text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, content_type, content_id, content_revision)
);
alter table public.user_content_favorites enable row level security;
revoke all on table public.user_content_favorites from anon, authenticated;
grant select on table public.user_content_favorites to authenticated;
grant all on table public.user_content_favorites to service_role;
create policy user_content_favorites_select_own on public.user_content_favorites
  for select to authenticated using ((select auth.uid()) = user_id);

-- Keep user-created PLUS vocabulary separate from the fixed v51 dictionary.
create table if not exists public.user_custom_vocabulary (
  user_id uuid not null references auth.users(id) on delete cascade,
  word_key text not null,
  english text not null check (length(btrim(english)) between 1 and 100),
  translation text not null check (length(btrim(translation)) between 1 and 200),
  emoji text,
  ipa text,
  created_at timestamptz not null default now(),
  primary key (user_id, word_key)
);
alter table public.user_custom_vocabulary enable row level security;
revoke all on table public.user_custom_vocabulary from anon, authenticated;
grant select on table public.user_custom_vocabulary to authenticated;
grant all on table public.user_custom_vocabulary to service_role;
create policy user_custom_vocabulary_select_own on public.user_custom_vocabulary
  for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.import_guest_snapshot(
  p_source_fingerprint text,
  p_schema_version integer,
  p_items jsonb,
  p_finalize boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_import$
declare
  v_user_id uuid := auth.uid();
  v_batch_id uuid;
  v_batch_status text;
  v_item jsonb;
  v_domain text;
  v_source_key text;
  v_payload jsonb;
  v_existing_payload jsonb;
  v_item_id uuid;
  v_outcome text;
  v_inserted integer := 0;
  v_skipped integer := 0;
  v_total integer := 0;
  v_completed integer := 0;
  v_status text;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_source_fingerprint is null
    or p_source_fingerprint !~ '^[a-f0-9]{64}$'
    or p_schema_version is distinct from 1
    or p_items is null
    or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) > 250
    or octet_length(p_items::text) > 524288 then
    raise exception 'Invalid guest import batch' using errcode = '22023';
  end if;

  insert into public.account_import_batches(
    user_id, source_kind, source_fingerprint, schema_version, status
  ) values (
    v_user_id, 'guest_snapshot', p_source_fingerprint, p_schema_version, 'started'
  )
  on conflict (user_id, source_kind, source_fingerprint) do nothing;

  select id, status into v_batch_id, v_batch_status
  from public.account_import_batches
  where user_id = v_user_id
    and source_kind = 'guest_snapshot'
    and source_fingerprint = p_source_fingerprint
  for update;

  if v_batch_status = 'rejected' then
    raise exception 'Guest import batch was rejected' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_total := v_total + 1;
    if jsonb_typeof(v_item) is distinct from 'object'
      or jsonb_typeof(v_item->'domain') is distinct from 'string'
      or jsonb_typeof(v_item->'source_key') is distinct from 'string'
      or jsonb_typeof(v_item->'payload') is distinct from 'object' then
      raise exception 'Invalid guest import item' using errcode = '22023';
    end if;

    v_domain := v_item->>'domain';
    v_source_key := btrim(v_item->>'source_key');
    v_payload := v_item->'payload';
    if v_source_key is null or v_source_key = '' or length(v_source_key) > 200
      or v_domain not in ('profile','preferences','lesson_progress','lesson_node_progress','favorite','story_progress','dialogue_progress','content_favorite','vocabulary_learning','legacy_srs_snapshot','custom_vocabulary') then
      raise exception 'Unsupported guest import item' using errcode = '22023';
    end if;

    if v_batch_status = 'applied' and not exists (
      select 1 from public.account_import_items
      where batch_id = v_batch_id and domain = v_domain and source_key = v_source_key
    ) then
      raise exception 'Cannot append to a completed guest import' using errcode = '22023';
    end if;

    insert into public.account_import_items(
      batch_id, user_id, domain, source_key, outcome, payload
    ) values (
      v_batch_id, v_user_id, v_domain, v_source_key, 'skipped', v_payload
    )
    on conflict (batch_id, domain, source_key) do nothing
    returning id into v_item_id;

    if v_item_id is null then
      select payload into v_existing_payload
      from public.account_import_items
      where batch_id = v_batch_id and domain = v_domain and source_key = v_source_key;
      if v_existing_payload is distinct from v_payload then
        raise exception 'Import item key was reused with different data' using errcode = '22023';
      end if;
      v_skipped := v_skipped + 1;
      continue;
    end if;

    v_outcome := 'inserted';

    if v_domain = 'profile' then
      if jsonb_typeof(v_payload->'display_name') is distinct from 'string'
        or length(v_payload->>'display_name') > 80 then
        raise exception 'Invalid profile import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.profiles where id = v_user_id and display_name <> '') then
        v_outcome := 'merged';
      end if;
      insert into public.profiles(id, display_name)
      values (v_user_id, btrim(v_payload->>'display_name'))
      on conflict (id) do update set
        display_name = case when public.profiles.display_name = ''
          then excluded.display_name else public.profiles.display_name end;

    elsif v_domain = 'preferences' then
      if jsonb_typeof(v_payload->'preferences') is distinct from 'object'
        or (v_payload ? 'ui_locale' and v_payload->>'ui_locale' not in ('ar','en','fr','es','tr'))
        or (v_payload ? 'time_zone' and (length(v_payload->>'time_zone') < 1 or length(v_payload->>'time_zone') > 100)) then
        raise exception 'Invalid preferences import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_preferences where user_id = v_user_id) then
        v_outcome := 'merged';
      end if;
      insert into public.user_preferences(user_id, preferences, ui_locale, time_zone)
      values (
        v_user_id,
        v_payload->'preferences',
        coalesce(v_payload->>'ui_locale','ar'),
        coalesce(v_payload->>'time_zone','UTC')
      )
      on conflict (user_id) do update set
        preferences = excluded.preferences || public.user_preferences.preferences,
        ui_locale = case when public.user_preferences.ui_locale = 'ar'
          then excluded.ui_locale else public.user_preferences.ui_locale end,
        time_zone = case when public.user_preferences.time_zone = 'UTC'
          then excluded.time_zone else public.user_preferences.time_zone end;

    elsif v_domain = 'lesson_progress' then
      if jsonb_typeof(v_payload->'percentage') is distinct from 'number'
        or (v_payload->>'percentage')::numeric < 0
        or (v_payload->>'percentage')::numeric > 100
        or jsonb_typeof(v_payload->'completed_at') is distinct from 'string' then
        raise exception 'Invalid lesson progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.lesson_progress where user_id = v_user_id and lesson_id = v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.lesson_progress(user_id, lesson_id, percentage, completed_at)
      values (v_user_id, v_source_key, (v_payload->>'percentage')::integer, (v_payload->>'completed_at')::timestamptz)
      on conflict (user_id, lesson_id) do update set
        percentage = greatest(public.lesson_progress.percentage, excluded.percentage),
        completed_at = greatest(public.lesson_progress.completed_at, excluded.completed_at);

    elsif v_domain = 'lesson_node_progress' then
      if v_payload->>'content_revision' is distinct from 'v51'
        or v_source_key !~ '^v51-path-node-(0[0-9]|[1-6][0-9]|7[0-4])$'
        or jsonb_typeof(v_payload->'stars') is distinct from 'number'
        or (v_payload->>'stars')::numeric <> trunc((v_payload->>'stars')::numeric)
        or (v_payload->>'stars')::integer < 0 or (v_payload->>'stars')::integer > 3 then
        raise exception 'Invalid legacy lesson node payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.lesson_node_progress where user_id=v_user_id and node_id=v_source_key and content_revision='v51') then
        v_outcome := 'merged';
      end if;
      insert into public.lesson_node_progress(user_id,node_id,content_revision,status,stars)
      values (v_user_id,v_source_key,'v51','completed',(v_payload->>'stars')::smallint)
      on conflict (user_id,node_id,content_revision) do update set
        status = 'completed',
        stars = greatest(public.lesson_node_progress.stars, excluded.stars);

    elsif v_domain = 'favorite' then
      if length(v_source_key) > 200 then
        raise exception 'Invalid favorite key' using errcode = '22023';
      end if;
      if exists (select 1 from public.vocabulary_favorites where user_id = v_user_id and word_id = v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.vocabulary_favorites(user_id, word_id)
      values (v_user_id, v_source_key)
      on conflict (user_id, word_id) do nothing;

    elsif v_domain = 'content_favorite' then
      if v_payload->>'content_type' is distinct from 'story' and v_payload->>'content_type' is distinct from 'dialogue'
        or v_payload->>'content_revision' is distinct from 'v51' then
        raise exception 'Invalid content favorite payload' using errcode = '22023';
      end if;
      if exists (
        select 1 from public.user_content_favorites
        where user_id = v_user_id and content_type = v_payload->>'content_type'
          and content_id = v_source_key and content_revision = 'v51'
      ) then
        v_outcome := 'merged';
      end if;
      insert into public.user_content_favorites(user_id,content_type,content_id,content_revision)
      values (v_user_id,v_payload->>'content_type',v_source_key,'v51')
      on conflict do nothing;

    elsif v_domain = 'vocabulary_learning' then
      if v_payload->>'content_revision' is distinct from 'v51'
        or (v_payload->>'status' is distinct from 'known' and v_payload->>'status' is distinct from 'mastered') then
        raise exception 'Invalid vocabulary learning payload' using errcode = '22023';
      end if;
      if exists (
        select 1 from public.vocabulary_learning_state
        where user_id = v_user_id and word_id = v_source_key and content_revision = 'v51'
      ) then
        v_outcome := 'merged';
      end if;
      insert into public.vocabulary_learning_state(
        user_id,word_id,content_revision,status,first_seen_at,last_seen_at,correct_count,incorrect_count
      ) values (v_user_id,v_source_key,'v51',v_payload->>'status',null,null,0,0)
      on conflict (user_id,word_id,content_revision) do update set
        status = case
          when public.vocabulary_learning_state.status = 'mastered' or excluded.status = 'mastered' then 'mastered'
          when public.vocabulary_learning_state.status = 'known' or excluded.status = 'known' then 'known'
          else public.vocabulary_learning_state.status end;

    elsif v_domain = 'custom_vocabulary' then
      if jsonb_typeof(v_payload->'english') is distinct from 'string'
        or jsonb_typeof(v_payload->'translation') is distinct from 'string'
        or length(btrim(v_payload->>'english')) not between 1 and 100
        or length(btrim(v_payload->>'translation')) not between 1 and 200
        or v_source_key is distinct from 'custom:' || lower(btrim(v_payload->>'english'))
        or (v_payload ? 'emoji' and jsonb_typeof(v_payload->'emoji') not in ('string','null'))
        or (v_payload ? 'ipa' and jsonb_typeof(v_payload->'ipa') not in ('string','null'))
        or length(coalesce(v_payload->>'emoji','')) > 32
        or length(coalesce(v_payload->>'ipa','')) > 120 then
        raise exception 'Invalid custom vocabulary payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_custom_vocabulary where user_id=v_user_id and word_key=v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.user_custom_vocabulary(user_id,word_key,english,translation,emoji,ipa)
      values (v_user_id,v_source_key,btrim(v_payload->>'english'),btrim(v_payload->>'translation'),
        nullif(v_payload->>'emoji',''),nullif(v_payload->>'ipa',''))
      on conflict (user_id,word_key) do nothing;

    elsif v_domain = 'legacy_srs_snapshot' then
      if v_payload->>'legacy_algorithm' is distinct from 'he-plus-box-v1'
        or jsonb_typeof(v_payload->'box') is distinct from 'number'
        or (v_payload->>'box')::integer < 0 or (v_payload->>'box')::integer > 5
        or jsonb_typeof(v_payload->'due_at') is distinct from 'string'
        or (v_payload->>'due_at')::timestamptz is null then
        raise exception 'Invalid legacy SRS snapshot' using errcode = '22023';
      end if;
      -- Keep the old schedule as an audit/recovery item only. It is NOT converted
      -- into the v51 1/10-minute SRS schedule because the algorithms differ.
      v_outcome := 'skipped';
      update public.account_import_items set reason_code = 'legacy_srs_algorithm_not_compatible'
      where id = v_item_id;

    elsif v_domain = 'story_progress' then
      if jsonb_typeof(v_payload->'content_revision') is distinct from 'string'
        or jsonb_typeof(v_payload->'status') is distinct from 'string'
        or v_payload->>'status' not in ('not_started','in_progress','completed')
        or jsonb_typeof(v_payload->'last_position') is distinct from 'number'
        or (v_payload->>'last_position')::integer < 0 then
        raise exception 'Invalid story progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_story_progress where user_id = v_user_id and story_id = v_source_key and content_revision = v_payload->>'content_revision') then
        v_outcome := 'merged';
      end if;
      insert into public.user_story_progress(user_id, story_id, content_revision, status, last_position, completed_at)
      values (v_user_id, v_source_key, v_payload->>'content_revision', v_payload->>'status',
        (v_payload->>'last_position')::integer, nullif(v_payload->>'completed_at','')::timestamptz)
      on conflict (user_id, story_id, content_revision) do update set
        status = case when excluded.status = 'completed' or public.user_story_progress.status = 'completed'
          then 'completed' when excluded.status = 'in_progress' or public.user_story_progress.status = 'in_progress'
          then 'in_progress' else 'not_started' end,
        last_position = greatest(public.user_story_progress.last_position, excluded.last_position),
        completed_at = coalesce(public.user_story_progress.completed_at, excluded.completed_at);

    elsif v_domain = 'dialogue_progress' then
      if jsonb_typeof(v_payload->'content_revision') is distinct from 'string'
        or jsonb_typeof(v_payload->'status') is distinct from 'string'
        or v_payload->>'status' not in ('not_started','in_progress','completed')
        or (v_payload ? 'best_score' and jsonb_typeof(v_payload->'best_score') <> 'null'
          and ((v_payload->>'best_score')::numeric < 0 or (v_payload->>'best_score')::numeric > 100))
        or (v_payload ? 'completion_count' and ((v_payload->>'completion_count')::integer < 0 or (v_payload->>'completion_count')::integer > 100000)) then
        raise exception 'Invalid dialogue progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_dialogue_progress where user_id = v_user_id and dialogue_id = v_source_key and content_revision = v_payload->>'content_revision') then
        v_outcome := 'merged';
      end if;
      insert into public.user_dialogue_progress(
        user_id, dialogue_id, content_revision, status, best_score, completion_count, completed_at
      ) values (
        v_user_id, v_source_key, v_payload->>'content_revision', v_payload->>'status',
        nullif(v_payload->>'best_score','')::numeric, coalesce((v_payload->>'completion_count')::integer,0),
        nullif(v_payload->>'completed_at','')::timestamptz
      )
      on conflict (user_id, dialogue_id, content_revision) do update set
        status = case when excluded.status = 'completed' or public.user_dialogue_progress.status = 'completed'
          then 'completed' when excluded.status = 'in_progress' or public.user_dialogue_progress.status = 'in_progress'
          then 'in_progress' else 'not_started' end,
        best_score = greatest(coalesce(public.user_dialogue_progress.best_score,0), coalesce(excluded.best_score,0)),
        completion_count = greatest(public.user_dialogue_progress.completion_count, excluded.completion_count),
        completed_at = coalesce(public.user_dialogue_progress.completed_at, excluded.completed_at);
    end if;

    update public.account_import_items
      set outcome = v_outcome
    where id = v_item_id;
    v_inserted := v_inserted + 1;
  end loop;

  if p_finalize then
    update public.account_import_batches
      set status = 'applied', completed_at = coalesce(completed_at, now()),
          summary = jsonb_build_object('items_seen', v_total, 'items_applied', v_inserted, 'items_replayed', v_skipped)
    where id = v_batch_id and user_id = v_user_id;
  end if;

  select status into v_status from public.account_import_batches
  where id = v_batch_id and user_id = v_user_id;
  select count(*)::integer into v_completed from public.account_import_items
  where batch_id = v_batch_id and user_id = v_user_id;

  return jsonb_build_object(
    'batch_id', v_batch_id,
    'status', v_status,
    'items_seen', v_total,
    'items_applied', v_inserted,
    'items_replayed', v_skipped,
    'items_recorded_total', v_completed
  );
end;
$lingivo_import$;

revoke all on function public.import_guest_snapshot(text, integer, jsonb, boolean) from public, anon;
grant execute on function public.import_guest_snapshot(text, integer, jsonb, boolean) to authenticated;
comment on function public.import_guest_snapshot(text, integer, jsonb, boolean)
  is 'Resumable, idempotent guest import for safe profile, preferences, lesson, vocabulary learning, favorites, story, dialogue and custom vocabulary data. Legacy SRS snapshots are retained for recovery but not activated under the different v51 schedule. Identity is auth.uid(); unverified economy balances, streaks, inventory and entitlements are not imported.';

        or v_payload->>'status' is distinct from 'completed'
        or jsonb_typeof(v_payload->'stars') is distinct from 'number'
        or (v_payload->>'stars')::numeric <> trunc((v_payload->>'stars')::numeric)
        or (v_payload->>'stars')::integer < 0 or (v_payload->>'stars')::integer > 3 then
        raise exception 'Invalid legacy lesson node payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.lesson_node_progress where user_id=v_user_id and node_id=v_source_key and content_revision='v51') then
        v_outcome := 'merged';
      end if;
      insert into public.lesson_node_progress(user_id,node_id,content_revision,status,stars)
      values (v_user_id,v_source_key,'v51','completed',(v_payload->>'stars')::smallint)
      on conflict (user_id,node_id,content_revision) do update set
        status = 'completed',
        stars = greatest(public.lesson_node_progress.stars, excluded.stars);

    elsif v_domain = 'favorite' then
      if length(v_source_key) > 200 then
        raise exception 'Invalid favorite key' using errcode = '22023';
      end if;
      if exists (select 1 from public.vocabulary_favorites where user_id = v_user_id and word_id = v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.vocabulary_favorites(user_id, word_id)
      values (v_user_id, v_source_key)
      on conflict (user_id, word_id) do nothing;

    elsif v_domain = 'content_favorite' then
      if v_payload->>'content_type' is distinct from 'story' and v_payload->>'content_type' is distinct from 'dialogue'
        or v_payload->>'content_revision' is distinct from 'v51' then
        raise exception 'Invalid content favorite payload' using errcode = '22023';
      end if;
      if exists (
        select 1 from public.user_content_favorites
        where user_id = v_user_id and content_type = v_payload->>'content_type'
          and content_id = v_source_key and content_revision = 'v51'
      ) then
        v_outcome := 'merged';
      end if;
      insert into public.user_content_favorites(user_id,content_type,content_id,content_revision)
      values (v_user_id,v_payload->>'content_type',v_source_key,'v51')
      on conflict do nothing;

    elsif v_domain = 'vocabulary_learning' then
      if v_payload->>'content_revision' is distinct from 'v51'
        or (v_payload->>'status' is distinct from 'known' and v_payload->>'status' is distinct from 'mastered') then
        raise exception 'Invalid vocabulary learning payload' using errcode = '22023';
      end if;
      if exists (
        select 1 from public.vocabulary_learning_state
        where user_id = v_user_id and word_id = v_source_key and content_revision = 'v51'
      ) then
        v_outcome := 'merged';
      end if;
      insert into public.vocabulary_learning_state(
        user_id,word_id,content_revision,status,first_seen_at,last_seen_at,correct_count,incorrect_count
      ) values (v_user_id,v_source_key,'v51',v_payload->>'status',null,null,0,0)
      on conflict (user_id,word_id,content_revision) do update set
        status = case
          when public.vocabulary_learning_state.status = 'mastered' or excluded.status = 'mastered' then 'mastered'
          when public.vocabulary_learning_state.status = 'known' or excluded.status = 'known' then 'known'
          else public.vocabulary_learning_state.status end;

    elsif v_domain = 'custom_vocabulary' then
      if jsonb_typeof(v_payload->'english') is distinct from 'string'
        or jsonb_typeof(v_payload->'translation') is distinct from 'string'
        or length(btrim(v_payload->>'english')) not between 1 and 100
        or length(btrim(v_payload->>'translation')) not between 1 and 200
        or v_source_key is distinct from 'custom:' || lower(btrim(v_payload->>'english'))
        or (v_payload ? 'emoji' and jsonb_typeof(v_payload->'emoji') not in ('string','null'))
        or (v_payload ? 'ipa' and jsonb_typeof(v_payload->'ipa') not in ('string','null'))
        or length(coalesce(v_payload->>'emoji','')) > 32
        or length(coalesce(v_payload->>'ipa','')) > 120 then
        raise exception 'Invalid custom vocabulary payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_custom_vocabulary where user_id=v_user_id and word_key=v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.user_custom_vocabulary(user_id,word_key,english,translation,emoji,ipa)
      values (v_user_id,v_source_key,btrim(v_payload->>'english'),btrim(v_payload->>'translation'),
        nullif(v_payload->>'emoji',''),nullif(v_payload->>'ipa',''))
      on conflict (user_id,word_key) do nothing;

    elsif v_domain = 'legacy_srs_snapshot' then
      if v_payload->>'legacy_algorithm' is distinct from 'he-plus-box-v1'
        or jsonb_typeof(v_payload->'box') is distinct from 'number'
        or (v_payload->>'box')::integer < 0 or (v_payload->>'box')::integer > 5
        or jsonb_typeof(v_payload->'due_at') is distinct from 'string'
        or (v_payload->>'due_at')::timestamptz is null then
        raise exception 'Invalid legacy SRS snapshot' using errcode = '22023';
      end if;
      -- Keep the old schedule as an audit/recovery item only. It is NOT converted
      -- into the v51 1/10-minute SRS schedule because the algorithms differ.
      v_outcome := 'skipped';
      update public.account_import_items set reason_code = 'legacy_srs_algorithm_not_compatible'
      where id = v_item_id;

    elsif v_domain = 'story_progress' then
      if jsonb_typeof(v_payload->'content_revision') is distinct from 'string'
        or jsonb_typeof(v_payload->'status') is distinct from 'string'
        or v_payload->>'status' not in ('not_started','in_progress','completed')
        or jsonb_typeof(v_payload->'last_position') is distinct from 'number'
        or (v_payload->>'last_position')::integer < 0 then
        raise exception 'Invalid story progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_story_progress where user_id = v_user_id and story_id = v_source_key and content_revision = v_payload->>'content_revision') then
        v_outcome := 'merged';
      end if;
      insert into public.user_story_progress(user_id, story_id, content_revision, status, last_position, completed_at)
      values (v_user_id, v_source_key, v_payload->>'content_revision', v_payload->>'status',
        (v_payload->>'last_position')::integer, nullif(v_payload->>'completed_at','')::timestamptz)
      on conflict (user_id, story_id, content_revision) do update set
        status = case when excluded.status = 'completed' or public.user_story_progress.status = 'completed'
          then 'completed' when excluded.status = 'in_progress' or public.user_story_progress.status = 'in_progress'
          then 'in_progress' else 'not_started' end,
        last_position = greatest(public.user_story_progress.last_position, excluded.last_position),
        completed_at = coalesce(public.user_story_progress.completed_at, excluded.completed_at);

    elsif v_domain = 'dialogue_progress' then
      if jsonb_typeof(v_payload->'content_revision') is distinct from 'string'
        or jsonb_typeof(v_payload->'status') is distinct from 'string'
        or v_payload->>'status' not in ('not_started','in_progress','completed')
        or (v_payload ? 'best_score' and jsonb_typeof(v_payload->'best_score') <> 'null'
          and ((v_payload->>'best_score')::numeric < 0 or (v_payload->>'best_score')::numeric > 100))
        or (v_payload ? 'completion_count' and ((v_payload->>'completion_count')::integer < 0 or (v_payload->>'completion_count')::integer > 100000)) then
        raise exception 'Invalid dialogue progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_dialogue_progress where user_id = v_user_id and dialogue_id = v_source_key and content_revision = v_payload->>'content_revision') then
        v_outcome := 'merged';
      end if;
      insert into public.user_dialogue_progress(
        user_id, dialogue_id, content_revision, status, best_score, completion_count, completed_at
      ) values (
        v_user_id, v_source_key, v_payload->>'content_revision', v_payload->>'status',
        nullif(v_payload->>'best_score','')::numeric, coalesce((v_payload->>'completion_count')::integer,0),
        nullif(v_payload->>'completed_at','')::timestamptz
      )
      on conflict (user_id, dialogue_id, content_revision) do update set
        status = case when excluded.status = 'completed' or public.user_dialogue_progress.status = 'completed'
          then 'completed' when excluded.status = 'in_progress' or public.user_dialogue_progress.status = 'in_progress'
          then 'in_progress' else 'not_started' end,
        best_score = greatest(coalesce(public.user_dialogue_progress.best_score,0), coalesce(excluded.best_score,0)),
        completion_count = greatest(public.user_dialogue_progress.completion_count, excluded.completion_count),
        completed_at = coalesce(public.user_dialogue_progress.completed_at, excluded.completed_at);
    end if;

    update public.account_import_items
      set outcome = v_outcome
    where id = v_item_id;
    v_inserted := v_inserted + 1;
  end loop;

  if p_finalize then
    update public.account_import_batches
      set status = 'applied', completed_at = coalesce(completed_at, now()),
          summary = jsonb_build_object('items_seen', v_total, 'items_applied', v_inserted, 'items_replayed', v_skipped)
    where id = v_batch_id and user_id = v_user_id;
  end if;

  select status into v_status from public.account_import_batches
  where id = v_batch_id and user_id = v_user_id;
  select count(*)::integer into v_completed from public.account_import_items
  where batch_id = v_batch_id and user_id = v_user_id;

  return jsonb_build_object(
    'batch_id', v_batch_id,
    'status', v_status,
    'items_seen', v_total,
    'items_applied', v_inserted,
    'items_replayed', v_skipped,
    'items_recorded_total', v_completed
  );
end;
$lingivo_import$;

revoke all on function public.import_guest_snapshot(text, integer, jsonb, boolean) from public, anon;
grant execute on function public.import_guest_snapshot(text, integer, jsonb, boolean) to authenticated;
comment on function public.import_guest_snapshot(text, integer, jsonb, boolean)
  is 'Resumable, idempotent guest import for safe profile, preferences, lesson, vocabulary learning, favorites, story, dialogue and custom vocabulary data. Legacy SRS snapshots are retained for recovery but not activated under the different v51 schedule. Identity is auth.uid(); unverified economy balances, streaks, inventory and entitlements are not imported.';

        or jsonb_typeof(v_payload->'stars') is distinct from 'number'
        or (v_payload->>'stars')::numeric <> trunc((v_payload->>'stars')::numeric)
        or (v_payload->>'stars')::integer < 0 or (v_payload->>'stars')::integer > 3 then
        raise exception 'Invalid legacy lesson node payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.lesson_node_progress where user_id=v_user_id and node_id=v_source_key and content_revision='v51') then
        v_outcome := 'merged';
      end if;
      insert into public.lesson_node_progress(user_id,node_id,content_revision,status,stars)
      values (v_user_id,v_source_key,'v51','completed',(v_payload->>'stars')::smallint)
      on conflict (user_id,node_id,content_revision) do update set
        status = 'completed',
        stars = greatest(public.lesson_node_progress.stars, excluded.stars);

    elsif v_domain = 'favorite' then
      if length(v_source_key) > 200 then
        raise exception 'Invalid favorite key' using errcode = '22023';
      end if;
      if exists (select 1 from public.vocabulary_favorites where user_id = v_user_id and word_id = v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.vocabulary_favorites(user_id, word_id)
      values (v_user_id, v_source_key)
      on conflict (user_id, word_id) do nothing;

    elsif v_domain = 'content_favorite' then
      if v_payload->>'content_type' is distinct from 'story' and v_payload->>'content_type' is distinct from 'dialogue'
        or v_payload->>'content_revision' is distinct from 'v51' then
        raise exception 'Invalid content favorite payload' using errcode = '22023';
      end if;
      if exists (
        select 1 from public.user_content_favorites
        where user_id = v_user_id and content_type = v_payload->>'content_type'
          and content_id = v_source_key and content_revision = 'v51'
      ) then
        v_outcome := 'merged';
      end if;
      insert into public.user_content_favorites(user_id,content_type,content_id,content_revision)
      values (v_user_id,v_payload->>'content_type',v_source_key,'v51')
      on conflict do nothing;

    elsif v_domain = 'vocabulary_learning' then
      if v_payload->>'content_revision' is distinct from 'v51'
        or (v_payload->>'status' is distinct from 'known' and v_payload->>'status' is distinct from 'mastered') then
        raise exception 'Invalid vocabulary learning payload' using errcode = '22023';
      end if;
      if exists (
        select 1 from public.vocabulary_learning_state
        where user_id = v_user_id and word_id = v_source_key and content_revision = 'v51'
      ) then
        v_outcome := 'merged';
      end if;
      insert into public.vocabulary_learning_state(
        user_id,word_id,content_revision,status,first_seen_at,last_seen_at,correct_count,incorrect_count
      ) values (v_user_id,v_source_key,'v51',v_payload->>'status',null,null,0,0)
      on conflict (user_id,word_id,content_revision) do update set
        status = case
          when public.vocabulary_learning_state.status = 'mastered' or excluded.status = 'mastered' then 'mastered'
          when public.vocabulary_learning_state.status = 'known' or excluded.status = 'known' then 'known'
          else public.vocabulary_learning_state.status end;

    elsif v_domain = 'custom_vocabulary' then
      if jsonb_typeof(v_payload->'english') is distinct from 'string'
        or jsonb_typeof(v_payload->'translation') is distinct from 'string'
        or length(btrim(v_payload->>'english')) not between 1 and 100
        or length(btrim(v_payload->>'translation')) not between 1 and 200
        or v_source_key is distinct from 'custom:' || lower(btrim(v_payload->>'english'))
        or (v_payload ? 'emoji' and jsonb_typeof(v_payload->'emoji') not in ('string','null'))
        or (v_payload ? 'ipa' and jsonb_typeof(v_payload->'ipa') not in ('string','null'))
        or length(coalesce(v_payload->>'emoji','')) > 32
        or length(coalesce(v_payload->>'ipa','')) > 120 then
        raise exception 'Invalid custom vocabulary payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_custom_vocabulary where user_id=v_user_id and word_key=v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.user_custom_vocabulary(user_id,word_key,english,translation,emoji,ipa)
      values (v_user_id,v_source_key,btrim(v_payload->>'english'),btrim(v_payload->>'translation'),
        nullif(v_payload->>'emoji',''),nullif(v_payload->>'ipa',''))
      on conflict (user_id,word_key) do nothing;

    elsif v_domain = 'legacy_srs_snapshot' then
      if v_payload->>'legacy_algorithm' is distinct from 'he-plus-box-v1'
        or jsonb_typeof(v_payload->'box') is distinct from 'number'
        or (v_payload->>'box')::integer < 0 or (v_payload->>'box')::integer > 5
        or jsonb_typeof(v_payload->'due_at') is distinct from 'string'
        or (v_payload->>'due_at')::timestamptz is null then
        raise exception 'Invalid legacy SRS snapshot' using errcode = '22023';
      end if;
      -- Keep the old schedule as an audit/recovery item only. It is NOT converted
      -- into the v51 1/10-minute SRS schedule because the algorithms differ.
      v_outcome := 'skipped';
      update public.account_import_items set reason_code = 'legacy_srs_algorithm_not_compatible'
      where id = v_item_id;

    elsif v_domain = 'story_progress' then
      if jsonb_typeof(v_payload->'content_revision') is distinct from 'string'
        or jsonb_typeof(v_payload->'status') is distinct from 'string'
        or v_payload->>'status' not in ('not_started','in_progress','completed')
        or jsonb_typeof(v_payload->'last_position') is distinct from 'number'
        or (v_payload->>'last_position')::integer < 0 then
        raise exception 'Invalid story progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_story_progress where user_id = v_user_id and story_id = v_source_key and content_revision = v_payload->>'content_revision') then
        v_outcome := 'merged';
      end if;
      insert into public.user_story_progress(user_id, story_id, content_revision, status, last_position, completed_at)
      values (v_user_id, v_source_key, v_payload->>'content_revision', v_payload->>'status',
        (v_payload->>'last_position')::integer, nullif(v_payload->>'completed_at','')::timestamptz)
      on conflict (user_id, story_id, content_revision) do update set
        status = case when excluded.status = 'completed' or public.user_story_progress.status = 'completed'
          then 'completed' when excluded.status = 'in_progress' or public.user_story_progress.status = 'in_progress'
          then 'in_progress' else 'not_started' end,
        last_position = greatest(public.user_story_progress.last_position, excluded.last_position),
        completed_at = coalesce(public.user_story_progress.completed_at, excluded.completed_at);

    elsif v_domain = 'dialogue_progress' then
      if jsonb_typeof(v_payload->'content_revision') is distinct from 'string'
        or jsonb_typeof(v_payload->'status') is distinct from 'string'
        or v_payload->>'status' not in ('not_started','in_progress','completed')
        or (v_payload ? 'best_score' and jsonb_typeof(v_payload->'best_score') <> 'null'
          and ((v_payload->>'best_score')::numeric < 0 or (v_payload->>'best_score')::numeric > 100))
        or (v_payload ? 'completion_count' and ((v_payload->>'completion_count')::integer < 0 or (v_payload->>'completion_count')::integer > 100000)) then
        raise exception 'Invalid dialogue progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_dialogue_progress where user_id = v_user_id and dialogue_id = v_source_key and content_revision = v_payload->>'content_revision') then
        v_outcome := 'merged';
      end if;
      insert into public.user_dialogue_progress(
        user_id, dialogue_id, content_revision, status, best_score, completion_count, completed_at
      ) values (
        v_user_id, v_source_key, v_payload->>'content_revision', v_payload->>'status',
        nullif(v_payload->>'best_score','')::numeric, coalesce((v_payload->>'completion_count')::integer,0),
        nullif(v_payload->>'completed_at','')::timestamptz
      )
      on conflict (user_id, dialogue_id, content_revision) do update set
        status = case when excluded.status = 'completed' or public.user_dialogue_progress.status = 'completed'
          then 'completed' when excluded.status = 'in_progress' or public.user_dialogue_progress.status = 'in_progress'
          then 'in_progress' else 'not_started' end,
        best_score = greatest(coalesce(public.user_dialogue_progress.best_score,0), coalesce(excluded.best_score,0)),
        completion_count = greatest(public.user_dialogue_progress.completion_count, excluded.completion_count),
        completed_at = coalesce(public.user_dialogue_progress.completed_at, excluded.completed_at);
    end if;

    update public.account_import_items
      set outcome = v_outcome
    where id = v_item_id;
    v_inserted := v_inserted + 1;
  end loop;

  if p_finalize then
    update public.account_import_batches
      set status = 'applied', completed_at = coalesce(completed_at, now()),
          summary = jsonb_build_object('items_seen', v_total, 'items_applied', v_inserted, 'items_replayed', v_skipped)
    where id = v_batch_id and user_id = v_user_id;
  end if;

  select status into v_status from public.account_import_batches
  where id = v_batch_id and user_id = v_user_id;
  select count(*)::integer into v_completed from public.account_import_items
  where batch_id = v_batch_id and user_id = v_user_id;

  return jsonb_build_object(
    'batch_id', v_batch_id,
    'status', v_status,
    'items_seen', v_total,
    'items_applied', v_inserted,
    'items_replayed', v_skipped,
    'items_recorded_total', v_completed
  );
end;
$lingivo_import$;

revoke all on function public.import_guest_snapshot(text, integer, jsonb, boolean) from public, anon;
grant execute on function public.import_guest_snapshot(text, integer, jsonb, boolean) to authenticated;
comment on function public.import_guest_snapshot(text, integer, jsonb, boolean)
  is 'Resumable, idempotent guest import for safe profile, preferences, lesson, vocabulary learning, favorites, story, dialogue and custom vocabulary data. Legacy SRS snapshots are retained for recovery but not activated under the different v51 schedule. Identity is auth.uid(); unverified economy balances, streaks, inventory and entitlements are not imported.';

        or v_payload->>'status' is distinct from 'completed'
        or jsonb_typeof(v_payload->'stars') is distinct from 'number'
        or (v_payload->>'stars')::numeric <> trunc((v_payload->>'stars')::numeric)
        or (v_payload->>'stars')::integer < 0 or (v_payload->>'stars')::integer > 3 then
        raise exception 'Invalid legacy lesson node payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.lesson_node_progress where user_id=v_user_id and node_id=v_source_key and content_revision='v51') then
        v_outcome := 'merged';
      end if;
      insert into public.lesson_node_progress(user_id,node_id,content_revision,status,stars)
      values (v_user_id,v_source_key,'v51','completed',(v_payload->>'stars')::smallint)
      on conflict (user_id,node_id,content_revision) do update set
        status = 'completed',
        stars = greatest(public.lesson_node_progress.stars, excluded.stars);

    elsif v_domain = 'favorite' then
      if length(v_source_key) > 200 then
        raise exception 'Invalid favorite key' using errcode = '22023';
      end if;
      if exists (select 1 from public.vocabulary_favorites where user_id = v_user_id and word_id = v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.vocabulary_favorites(user_id, word_id)
      values (v_user_id, v_source_key)
      on conflict (user_id, word_id) do nothing;

    elsif v_domain = 'content_favorite' then
      if v_payload->>'content_type' is distinct from 'story' and v_payload->>'content_type' is distinct from 'dialogue'
        or v_payload->>'content_revision' is distinct from 'v51' then
        raise exception 'Invalid content favorite payload' using errcode = '22023';
      end if;
      if exists (
        select 1 from public.user_content_favorites
        where user_id = v_user_id and content_type = v_payload->>'content_type'
          and content_id = v_source_key and content_revision = 'v51'
      ) then
        v_outcome := 'merged';
      end if;
      insert into public.user_content_favorites(user_id,content_type,content_id,content_revision)
      values (v_user_id,v_payload->>'content_type',v_source_key,'v51')
      on conflict do nothing;

    elsif v_domain = 'vocabulary_learning' then
      if v_payload->>'content_revision' is distinct from 'v51'
        or (v_payload->>'status' is distinct from 'known' and v_payload->>'status' is distinct from 'mastered') then
        raise exception 'Invalid vocabulary learning payload' using errcode = '22023';
      end if;
      if exists (
        select 1 from public.vocabulary_learning_state
        where user_id = v_user_id and word_id = v_source_key and content_revision = 'v51'
      ) then
        v_outcome := 'merged';
      end if;
      insert into public.vocabulary_learning_state(
        user_id,word_id,content_revision,status,first_seen_at,last_seen_at,correct_count,incorrect_count
      ) values (v_user_id,v_source_key,'v51',v_payload->>'status',null,null,0,0)
      on conflict (user_id,word_id,content_revision) do update set
        status = case
          when public.vocabulary_learning_state.status = 'mastered' or excluded.status = 'mastered' then 'mastered'
          when public.vocabulary_learning_state.status = 'known' or excluded.status = 'known' then 'known'
          else public.vocabulary_learning_state.status end;

    elsif v_domain = 'custom_vocabulary' then
      if jsonb_typeof(v_payload->'english') is distinct from 'string'
        or jsonb_typeof(v_payload->'translation') is distinct from 'string'
        or length(btrim(v_payload->>'english')) not between 1 and 100
        or length(btrim(v_payload->>'translation')) not between 1 and 200
        or v_source_key is distinct from 'custom:' || lower(btrim(v_payload->>'english'))
        or (v_payload ? 'emoji' and jsonb_typeof(v_payload->'emoji') not in ('string','null'))
        or (v_payload ? 'ipa' and jsonb_typeof(v_payload->'ipa') not in ('string','null'))
        or length(coalesce(v_payload->>'emoji','')) > 32
        or length(coalesce(v_payload->>'ipa','')) > 120 then
        raise exception 'Invalid custom vocabulary payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_custom_vocabulary where user_id=v_user_id and word_key=v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.user_custom_vocabulary(user_id,word_key,english,translation,emoji,ipa)
      values (v_user_id,v_source_key,btrim(v_payload->>'english'),btrim(v_payload->>'translation'),
        nullif(v_payload->>'emoji',''),nullif(v_payload->>'ipa',''))
      on conflict (user_id,word_key) do nothing;

    elsif v_domain = 'legacy_srs_snapshot' then
      if v_payload->>'legacy_algorithm' is distinct from 'he-plus-box-v1'
        or jsonb_typeof(v_payload->'box') is distinct from 'number'
        or (v_payload->>'box')::integer < 0 or (v_payload->>'box')::integer > 5
        or jsonb_typeof(v_payload->'due_at') is distinct from 'string'
        or (v_payload->>'due_at')::timestamptz is null then
        raise exception 'Invalid legacy SRS snapshot' using errcode = '22023';
      end if;
      -- Keep the old schedule as an audit/recovery item only. It is NOT converted
      -- into the v51 1/10-minute SRS schedule because the algorithms differ.
      v_outcome := 'skipped';
      update public.account_import_items set reason_code = 'legacy_srs_algorithm_not_compatible'
      where id = v_item_id;

    elsif v_domain = 'story_progress' then
      if jsonb_typeof(v_payload->'content_revision') is distinct from 'string'
        or jsonb_typeof(v_payload->'status') is distinct from 'string'
        or v_payload->>'status' not in ('not_started','in_progress','completed')
        or jsonb_typeof(v_payload->'last_position') is distinct from 'number'
        or (v_payload->>'last_position')::integer < 0 then
        raise exception 'Invalid story progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_story_progress where user_id = v_user_id and story_id = v_source_key and content_revision = v_payload->>'content_revision') then
        v_outcome := 'merged';
      end if;
      insert into public.user_story_progress(user_id, story_id, content_revision, status, last_position, completed_at)
      values (v_user_id, v_source_key, v_payload->>'content_revision', v_payload->>'status',
        (v_payload->>'last_position')::integer, nullif(v_payload->>'completed_at','')::timestamptz)
      on conflict (user_id, story_id, content_revision) do update set
        status = case when excluded.status = 'completed' or public.user_story_progress.status = 'completed'
          then 'completed' when excluded.status = 'in_progress' or public.user_story_progress.status = 'in_progress'
          then 'in_progress' else 'not_started' end,
        last_position = greatest(public.user_story_progress.last_position, excluded.last_position),
        completed_at = coalesce(public.user_story_progress.completed_at, excluded.completed_at);

    elsif v_domain = 'dialogue_progress' then
      if jsonb_typeof(v_payload->'content_revision') is distinct from 'string'
        or jsonb_typeof(v_payload->'status') is distinct from 'string'
        or v_payload->>'status' not in ('not_started','in_progress','completed')
        or (v_payload ? 'best_score' and jsonb_typeof(v_payload->'best_score') <> 'null'
          and ((v_payload->>'best_score')::numeric < 0 or (v_payload->>'best_score')::numeric > 100))
        or (v_payload ? 'completion_count' and ((v_payload->>'completion_count')::integer < 0 or (v_payload->>'completion_count')::integer > 100000)) then
        raise exception 'Invalid dialogue progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_dialogue_progress where user_id = v_user_id and dialogue_id = v_source_key and content_revision = v_payload->>'content_revision') then
        v_outcome := 'merged';
      end if;
      insert into public.user_dialogue_progress(
        user_id, dialogue_id, content_revision, status, best_score, completion_count, completed_at
      ) values (
        v_user_id, v_source_key, v_payload->>'content_revision', v_payload->>'status',
        nullif(v_payload->>'best_score','')::numeric, coalesce((v_payload->>'completion_count')::integer,0),
        nullif(v_payload->>'completed_at','')::timestamptz
      )
      on conflict (user_id, dialogue_id, content_revision) do update set
        status = case when excluded.status = 'completed' or public.user_dialogue_progress.status = 'completed'
          then 'completed' when excluded.status = 'in_progress' or public.user_dialogue_progress.status = 'in_progress'
          then 'in_progress' else 'not_started' end,
        best_score = greatest(coalesce(public.user_dialogue_progress.best_score,0), coalesce(excluded.best_score,0)),
        completion_count = greatest(public.user_dialogue_progress.completion_count, excluded.completion_count),
        completed_at = coalesce(public.user_dialogue_progress.completed_at, excluded.completed_at);
    end if;

    update public.account_import_items
      set outcome = v_outcome
    where id = v_item_id;
    v_inserted := v_inserted + 1;
  end loop;

  if p_finalize then
    update public.account_import_batches
      set status = 'applied', completed_at = coalesce(completed_at, now()),
          summary = jsonb_build_object('items_seen', v_total, 'items_applied', v_inserted, 'items_replayed', v_skipped)
    where id = v_batch_id and user_id = v_user_id;
  end if;

  select status into v_status from public.account_import_batches
  where id = v_batch_id and user_id = v_user_id;
  select count(*)::integer into v_completed from public.account_import_items
  where batch_id = v_batch_id and user_id = v_user_id;

  return jsonb_build_object(
    'batch_id', v_batch_id,
    'status', v_status,
    'items_seen', v_total,
    'items_applied', v_inserted,
    'items_replayed', v_skipped,
    'items_recorded_total', v_completed
  );
end;
$lingivo_import$;

revoke all on function public.import_guest_snapshot(text, integer, jsonb, boolean) from public, anon;
grant execute on function public.import_guest_snapshot(text, integer, jsonb, boolean) to authenticated;
comment on function public.import_guest_snapshot(text, integer, jsonb, boolean)
  is 'Resumable, idempotent guest import for safe profile, preferences, lesson, vocabulary learning, favorites, story, dialogue and custom vocabulary data. Legacy SRS snapshots are retained for recovery but not activated under the different v51 schedule. Identity is auth.uid(); unverified economy balances, streaks, inventory and entitlements are not imported.';

        or jsonb_typeof(v_payload->'stars') is distinct from 'number'
        or (v_payload->>'stars')::numeric <> trunc((v_payload->>'stars')::numeric)
        or (v_payload->>'stars')::integer < 0 or (v_payload->>'stars')::integer > 3 then
        raise exception 'Invalid legacy lesson node payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.lesson_node_progress where user_id=v_user_id and node_id=v_source_key and content_revision='v51') then
        v_outcome := 'merged';
      end if;
      insert into public.lesson_node_progress(user_id,node_id,content_revision,status,stars)
      values (v_user_id,v_source_key,'v51','completed',(v_payload->>'stars')::smallint)
      on conflict (user_id,node_id,content_revision) do update set
        status = 'completed',
        stars = greatest(public.lesson_node_progress.stars, excluded.stars);

    elsif v_domain = 'favorite' then
      if length(v_source_key) > 200 then
        raise exception 'Invalid favorite key' using errcode = '22023';
      end if;
      if exists (select 1 from public.vocabulary_favorites where user_id = v_user_id and word_id = v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.vocabulary_favorites(user_id, word_id)
      values (v_user_id, v_source_key)
      on conflict (user_id, word_id) do nothing;

    elsif v_domain = 'content_favorite' then
      if v_payload->>'content_type' is distinct from 'story' and v_payload->>'content_type' is distinct from 'dialogue'
        or v_payload->>'content_revision' is distinct from 'v51' then
        raise exception 'Invalid content favorite payload' using errcode = '22023';
      end if;
      if exists (
        select 1 from public.user_content_favorites
        where user_id = v_user_id and content_type = v_payload->>'content_type'
          and content_id = v_source_key and content_revision = 'v51'
      ) then
        v_outcome := 'merged';
      end if;
      insert into public.user_content_favorites(user_id,content_type,content_id,content_revision)
      values (v_user_id,v_payload->>'content_type',v_source_key,'v51')
      on conflict do nothing;

    elsif v_domain = 'vocabulary_learning' then
      if v_payload->>'content_revision' is distinct from 'v51'
        or (v_payload->>'status' is distinct from 'known' and v_payload->>'status' is distinct from 'mastered') then
        raise exception 'Invalid vocabulary learning payload' using errcode = '22023';
      end if;
      if exists (
        select 1 from public.vocabulary_learning_state
        where user_id = v_user_id and word_id = v_source_key and content_revision = 'v51'
      ) then
        v_outcome := 'merged';
      end if;
      insert into public.vocabulary_learning_state(
        user_id,word_id,content_revision,status,first_seen_at,last_seen_at,correct_count,incorrect_count
      ) values (v_user_id,v_source_key,'v51',v_payload->>'status',null,null,0,0)
      on conflict (user_id,word_id,content_revision) do update set
        status = case
          when public.vocabulary_learning_state.status = 'mastered' or excluded.status = 'mastered' then 'mastered'
          when public.vocabulary_learning_state.status = 'known' or excluded.status = 'known' then 'known'
          else public.vocabulary_learning_state.status end;

    elsif v_domain = 'custom_vocabulary' then
      if jsonb_typeof(v_payload->'english') is distinct from 'string'
        or jsonb_typeof(v_payload->'translation') is distinct from 'string'
        or length(btrim(v_payload->>'english')) not between 1 and 100
        or length(btrim(v_payload->>'translation')) not between 1 and 200
        or v_source_key is distinct from 'custom:' || lower(btrim(v_payload->>'english'))
        or (v_payload ? 'emoji' and jsonb_typeof(v_payload->'emoji') not in ('string','null'))
        or (v_payload ? 'ipa' and jsonb_typeof(v_payload->'ipa') not in ('string','null'))
        or length(coalesce(v_payload->>'emoji','')) > 32
        or length(coalesce(v_payload->>'ipa','')) > 120 then
        raise exception 'Invalid custom vocabulary payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_custom_vocabulary where user_id=v_user_id and word_key=v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.user_custom_vocabulary(user_id,word_key,english,translation,emoji,ipa)
      values (v_user_id,v_source_key,btrim(v_payload->>'english'),btrim(v_payload->>'translation'),
        nullif(v_payload->>'emoji',''),nullif(v_payload->>'ipa',''))
      on conflict (user_id,word_key) do nothing;

    elsif v_domain = 'legacy_srs_snapshot' then
      if v_payload->>'legacy_algorithm' is distinct from 'he-plus-box-v1'
        or jsonb_typeof(v_payload->'box') is distinct from 'number'
        or (v_payload->>'box')::integer < 0 or (v_payload->>'box')::integer > 5
        or jsonb_typeof(v_payload->'due_at') is distinct from 'string'
        or (v_payload->>'due_at')::timestamptz is null then
        raise exception 'Invalid legacy SRS snapshot' using errcode = '22023';
      end if;
      -- Keep the old schedule as an audit/recovery item only. It is NOT converted
      -- into the v51 1/10-minute SRS schedule because the algorithms differ.
      v_outcome := 'skipped';
      update public.account_import_items set reason_code = 'legacy_srs_algorithm_not_compatible'
      where id = v_item_id;

    elsif v_domain = 'story_progress' then
      if jsonb_typeof(v_payload->'content_revision') is distinct from 'string'
        or jsonb_typeof(v_payload->'status') is distinct from 'string'
        or v_payload->>'status' not in ('not_started','in_progress','completed')
        or jsonb_typeof(v_payload->'last_position') is distinct from 'number'
        or (v_payload->>'last_position')::integer < 0 then
        raise exception 'Invalid story progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_story_progress where user_id = v_user_id and story_id = v_source_key and content_revision = v_payload->>'content_revision') then
        v_outcome := 'merged';
      end if;
      insert into public.user_story_progress(user_id, story_id, content_revision, status, last_position, completed_at)
      values (v_user_id, v_source_key, v_payload->>'content_revision', v_payload->>'status',
        (v_payload->>'last_position')::integer, nullif(v_payload->>'completed_at','')::timestamptz)
      on conflict (user_id, story_id, content_revision) do update set
        status = case when excluded.status = 'completed' or public.user_story_progress.status = 'completed'
          then 'completed' when excluded.status = 'in_progress' or public.user_story_progress.status = 'in_progress'
          then 'in_progress' else 'not_started' end,
        last_position = greatest(public.user_story_progress.last_position, excluded.last_position),
        completed_at = coalesce(public.user_story_progress.completed_at, excluded.completed_at);

    elsif v_domain = 'dialogue_progress' then
      if jsonb_typeof(v_payload->'content_revision') is distinct from 'string'
        or jsonb_typeof(v_payload->'status') is distinct from 'string'
        or v_payload->>'status' not in ('not_started','in_progress','completed')
        or (v_payload ? 'best_score' and jsonb_typeof(v_payload->'best_score') <> 'null'
          and ((v_payload->>'best_score')::numeric < 0 or (v_payload->>'best_score')::numeric > 100))
        or (v_payload ? 'completion_count' and ((v_payload->>'completion_count')::integer < 0 or (v_payload->>'completion_count')::integer > 100000)) then
        raise exception 'Invalid dialogue progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_dialogue_progress where user_id = v_user_id and dialogue_id = v_source_key and content_revision = v_payload->>'content_revision') then
        v_outcome := 'merged';
      end if;
      insert into public.user_dialogue_progress(
        user_id, dialogue_id, content_revision, status, best_score, completion_count, completed_at
      ) values (
        v_user_id, v_source_key, v_payload->>'content_revision', v_payload->>'status',
        nullif(v_payload->>'best_score','')::numeric, coalesce((v_payload->>'completion_count')::integer,0),
        nullif(v_payload->>'completed_at','')::timestamptz
      )
      on conflict (user_id, dialogue_id, content_revision) do update set
        status = case when excluded.status = 'completed' or public.user_dialogue_progress.status = 'completed'
          then 'completed' when excluded.status = 'in_progress' or public.user_dialogue_progress.status = 'in_progress'
          then 'in_progress' else 'not_started' end,
        best_score = greatest(coalesce(public.user_dialogue_progress.best_score,0), coalesce(excluded.best_score,0)),
        completion_count = greatest(public.user_dialogue_progress.completion_count, excluded.completion_count),
        completed_at = coalesce(public.user_dialogue_progress.completed_at, excluded.completed_at);
    end if;

    update public.account_import_items
      set outcome = v_outcome
    where id = v_item_id;
    v_inserted := v_inserted + 1;
  end loop;

  if p_finalize then
    update public.account_import_batches
      set status = 'applied', completed_at = coalesce(completed_at, now()),
          summary = jsonb_build_object('items_seen', v_total, 'items_applied', v_inserted, 'items_replayed', v_skipped)
    where id = v_batch_id and user_id = v_user_id;
  end if;

  select status into v_status from public.account_import_batches
  where id = v_batch_id and user_id = v_user_id;
  select count(*)::integer into v_completed from public.account_import_items
  where batch_id = v_batch_id and user_id = v_user_id;

  return jsonb_build_object(
    'batch_id', v_batch_id,
    'status', v_status,
    'items_seen', v_total,
    'items_applied', v_inserted,
    'items_replayed', v_skipped,
    'items_recorded_total', v_completed
  );
end;
$lingivo_import$;

revoke all on function public.import_guest_snapshot(text, integer, jsonb, boolean) from public, anon;
grant execute on function public.import_guest_snapshot(text, integer, jsonb, boolean) to authenticated;
comment on function public.import_guest_snapshot(text, integer, jsonb, boolean)
  is 'Resumable, idempotent guest import for safe profile, preferences, lesson, vocabulary learning, favorites, story, dialogue and custom vocabulary data. Legacy SRS snapshots are retained for recovery but not activated under the different v51 schedule. Identity is auth.uid(); unverified economy balances, streaks, inventory and entitlements are not imported.';

        or v_payload->>'status' is distinct from 'completed'
        or jsonb_typeof(v_payload->'stars') is distinct from 'number'
        or (v_payload->>'stars')::numeric <> trunc((v_payload->>'stars')::numeric)
        or (v_payload->>'stars')::integer < 0 or (v_payload->>'stars')::integer > 3 then
        raise exception 'Invalid legacy lesson node payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.lesson_node_progress where user_id=v_user_id and node_id=v_source_key and content_revision='v51') then
        v_outcome := 'merged';
      end if;
      insert into public.lesson_node_progress(user_id,node_id,content_revision,status,stars)
      values (v_user_id,v_source_key,'v51','completed',(v_payload->>'stars')::smallint)
      on conflict (user_id,node_id,content_revision) do update set
        status = 'completed',
        stars = greatest(public.lesson_node_progress.stars, excluded.stars);

    elsif v_domain = 'favorite' then
      if length(v_source_key) > 200 then
        raise exception 'Invalid favorite key' using errcode = '22023';
      end if;
      if exists (select 1 from public.vocabulary_favorites where user_id = v_user_id and word_id = v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.vocabulary_favorites(user_id, word_id)
      values (v_user_id, v_source_key)
      on conflict (user_id, word_id) do nothing;

    elsif v_domain = 'content_favorite' then
      if v_payload->>'content_type' is distinct from 'story' and v_payload->>'content_type' is distinct from 'dialogue'
        or v_payload->>'content_revision' is distinct from 'v51' then
        raise exception 'Invalid content favorite payload' using errcode = '22023';
      end if;
      if exists (
        select 1 from public.user_content_favorites
        where user_id = v_user_id and content_type = v_payload->>'content_type'
          and content_id = v_source_key and content_revision = 'v51'
      ) then
        v_outcome := 'merged';
      end if;
      insert into public.user_content_favorites(user_id,content_type,content_id,content_revision)
      values (v_user_id,v_payload->>'content_type',v_source_key,'v51')
      on conflict do nothing;

    elsif v_domain = 'vocabulary_learning' then
      if v_payload->>'content_revision' is distinct from 'v51'
        or (v_payload->>'status' is distinct from 'known' and v_payload->>'status' is distinct from 'mastered') then
        raise exception 'Invalid vocabulary learning payload' using errcode = '22023';
      end if;
      if exists (
        select 1 from public.vocabulary_learning_state
        where user_id = v_user_id and word_id = v_source_key and content_revision = 'v51'
      ) then
        v_outcome := 'merged';
      end if;
      insert into public.vocabulary_learning_state(
        user_id,word_id,content_revision,status,first_seen_at,last_seen_at,correct_count,incorrect_count
      ) values (v_user_id,v_source_key,'v51',v_payload->>'status',null,null,0,0)
      on conflict (user_id,word_id,content_revision) do update set
        status = case
          when public.vocabulary_learning_state.status = 'mastered' or excluded.status = 'mastered' then 'mastered'
          when public.vocabulary_learning_state.status = 'known' or excluded.status = 'known' then 'known'
          else public.vocabulary_learning_state.status end;

    elsif v_domain = 'custom_vocabulary' then
      if jsonb_typeof(v_payload->'english') is distinct from 'string'
        or jsonb_typeof(v_payload->'translation') is distinct from 'string'
        or length(btrim(v_payload->>'english')) not between 1 and 100
        or length(btrim(v_payload->>'translation')) not between 1 and 200
        or v_source_key is distinct from 'custom:' || lower(btrim(v_payload->>'english'))
        or (v_payload ? 'emoji' and jsonb_typeof(v_payload->'emoji') not in ('string','null'))
        or (v_payload ? 'ipa' and jsonb_typeof(v_payload->'ipa') not in ('string','null'))
        or length(coalesce(v_payload->>'emoji','')) > 32
        or length(coalesce(v_payload->>'ipa','')) > 120 then
        raise exception 'Invalid custom vocabulary payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_custom_vocabulary where user_id=v_user_id and word_key=v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.user_custom_vocabulary(user_id,word_key,english,translation,emoji,ipa)
      values (v_user_id,v_source_key,btrim(v_payload->>'english'),btrim(v_payload->>'translation'),
        nullif(v_payload->>'emoji',''),nullif(v_payload->>'ipa',''))
      on conflict (user_id,word_key) do nothing;

    elsif v_domain = 'legacy_srs_snapshot' then
      if v_payload->>'legacy_algorithm' is distinct from 'he-plus-box-v1'
        or jsonb_typeof(v_payload->'box') is distinct from 'number'
        or (v_payload->>'box')::integer < 0 or (v_payload->>'box')::integer > 5
        or jsonb_typeof(v_payload->'due_at') is distinct from 'string'
        or (v_payload->>'due_at')::timestamptz is null then
        raise exception 'Invalid legacy SRS snapshot' using errcode = '22023';
      end if;
      -- Keep the old schedule as an audit/recovery item only. It is NOT converted
      -- into the v51 1/10-minute SRS schedule because the algorithms differ.
      v_outcome := 'skipped';
      update public.account_import_items set reason_code = 'legacy_srs_algorithm_not_compatible'
      where id = v_item_id;

    elsif v_domain = 'story_progress' then
      if jsonb_typeof(v_payload->'content_revision') is distinct from 'string'
        or jsonb_typeof(v_payload->'status') is distinct from 'string'
        or v_payload->>'status' not in ('not_started','in_progress','completed')
        or jsonb_typeof(v_payload->'last_position') is distinct from 'number'
        or (v_payload->>'last_position')::integer < 0 then
        raise exception 'Invalid story progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_story_progress where user_id = v_user_id and story_id = v_source_key and content_revision = v_payload->>'content_revision') then
        v_outcome := 'merged';
      end if;
      insert into public.user_story_progress(user_id, story_id, content_revision, status, last_position, completed_at)
      values (v_user_id, v_source_key, v_payload->>'content_revision', v_payload->>'status',
        (v_payload->>'last_position')::integer, nullif(v_payload->>'completed_at','')::timestamptz)
      on conflict (user_id, story_id, content_revision) do update set
        status = case when excluded.status = 'completed' or public.user_story_progress.status = 'completed'
          then 'completed' when excluded.status = 'in_progress' or public.user_story_progress.status = 'in_progress'
          then 'in_progress' else 'not_started' end,
        last_position = greatest(public.user_story_progress.last_position, excluded.last_position),
        completed_at = coalesce(public.user_story_progress.completed_at, excluded.completed_at);

    elsif v_domain = 'dialogue_progress' then
      if jsonb_typeof(v_payload->'content_revision') is distinct from 'string'
        or jsonb_typeof(v_payload->'status') is distinct from 'string'
        or v_payload->>'status' not in ('not_started','in_progress','completed')
        or (v_payload ? 'best_score' and jsonb_typeof(v_payload->'best_score') <> 'null'
          and ((v_payload->>'best_score')::numeric < 0 or (v_payload->>'best_score')::numeric > 100))
        or (v_payload ? 'completion_count' and ((v_payload->>'completion_count')::integer < 0 or (v_payload->>'completion_count')::integer > 100000)) then
        raise exception 'Invalid dialogue progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_dialogue_progress where user_id = v_user_id and dialogue_id = v_source_key and content_revision = v_payload->>'content_revision') then
        v_outcome := 'merged';
      end if;
      insert into public.user_dialogue_progress(
        user_id, dialogue_id, content_revision, status, best_score, completion_count, completed_at
      ) values (
        v_user_id, v_source_key, v_payload->>'content_revision', v_payload->>'status',
        nullif(v_payload->>'best_score','')::numeric, coalesce((v_payload->>'completion_count')::integer,0),
        nullif(v_payload->>'completed_at','')::timestamptz
      )
      on conflict (user_id, dialogue_id, content_revision) do update set
        status = case when excluded.status = 'completed' or public.user_dialogue_progress.status = 'completed'
          then 'completed' when excluded.status = 'in_progress' or public.user_dialogue_progress.status = 'in_progress'
          then 'in_progress' else 'not_started' end,
        best_score = greatest(coalesce(public.user_dialogue_progress.best_score,0), coalesce(excluded.best_score,0)),
        completion_count = greatest(public.user_dialogue_progress.completion_count, excluded.completion_count),
        completed_at = coalesce(public.user_dialogue_progress.completed_at, excluded.completed_at);
    end if;

    update public.account_import_items
      set outcome = v_outcome
    where id = v_item_id;
    v_inserted := v_inserted + 1;
  end loop;

  if p_finalize then
    update public.account_import_batches
      set status = 'applied', completed_at = coalesce(completed_at, now()),
          summary = jsonb_build_object('items_seen', v_total, 'items_applied', v_inserted, 'items_replayed', v_skipped)
    where id = v_batch_id and user_id = v_user_id;
  end if;

  select status into v_status from public.account_import_batches
  where id = v_batch_id and user_id = v_user_id;
  select count(*)::integer into v_completed from public.account_import_items
  where batch_id = v_batch_id and user_id = v_user_id;

  return jsonb_build_object(
    'batch_id', v_batch_id,
    'status', v_status,
    'items_seen', v_total,
    'items_applied', v_inserted,
    'items_replayed', v_skipped,
    'items_recorded_total', v_completed
  );
end;
$lingivo_import$;

revoke all on function public.import_guest_snapshot(text, integer, jsonb, boolean) from public, anon;
grant execute on function public.import_guest_snapshot(text, integer, jsonb, boolean) to authenticated;
comment on function public.import_guest_snapshot(text, integer, jsonb, boolean)
  is 'Resumable, idempotent guest import for safe profile, preferences, lesson, vocabulary learning, favorites, story, dialogue and custom vocabulary data. Legacy SRS snapshots are retained for recovery but not activated under the different v51 schedule. Identity is auth.uid(); unverified economy balances, streaks, inventory and entitlements are not imported.';

        or jsonb_typeof(v_payload->'stars') is distinct from 'number'
        or (v_payload->>'stars')::numeric <> trunc((v_payload->>'stars')::numeric)
        or (v_payload->>'stars')::integer < 0 or (v_payload->>'stars')::integer > 3 then
        raise exception 'Invalid legacy lesson node payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.lesson_node_progress where user_id=v_user_id and node_id=v_source_key and content_revision='v51') then
        v_outcome := 'merged';
      end if;
      insert into public.lesson_node_progress(user_id,node_id,content_revision,status,stars)
      values (v_user_id,v_source_key,'v51','completed',(v_payload->>'stars')::smallint)
      on conflict (user_id,node_id,content_revision) do update set
        status = 'completed',
        stars = greatest(public.lesson_node_progress.stars, excluded.stars);

    elsif v_domain = 'favorite' then
      if length(v_source_key) > 200 then
        raise exception 'Invalid favorite key' using errcode = '22023';
      end if;
      if exists (select 1 from public.vocabulary_favorites where user_id = v_user_id and word_id = v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.vocabulary_favorites(user_id, word_id)
      values (v_user_id, v_source_key)
      on conflict (user_id, word_id) do nothing;

    elsif v_domain = 'content_favorite' then
      if v_payload->>'content_type' is distinct from 'story' and v_payload->>'content_type' is distinct from 'dialogue'
        or v_payload->>'content_revision' is distinct from 'v51' then
        raise exception 'Invalid content favorite payload' using errcode = '22023';
      end if;
      if exists (
        select 1 from public.user_content_favorites
        where user_id = v_user_id and content_type = v_payload->>'content_type'
          and content_id = v_source_key and content_revision = 'v51'
      ) then
        v_outcome := 'merged';
      end if;
      insert into public.user_content_favorites(user_id,content_type,content_id,content_revision)
      values (v_user_id,v_payload->>'content_type',v_source_key,'v51')
      on conflict do nothing;

    elsif v_domain = 'vocabulary_learning' then
      if v_payload->>'content_revision' is distinct from 'v51'
        or (v_payload->>'status' is distinct from 'known' and v_payload->>'status' is distinct from 'mastered') then
        raise exception 'Invalid vocabulary learning payload' using errcode = '22023';
      end if;
      if exists (
        select 1 from public.vocabulary_learning_state
        where user_id = v_user_id and word_id = v_source_key and content_revision = 'v51'
      ) then
        v_outcome := 'merged';
      end if;
      insert into public.vocabulary_learning_state(
        user_id,word_id,content_revision,status,first_seen_at,last_seen_at,correct_count,incorrect_count
      ) values (v_user_id,v_source_key,'v51',v_payload->>'status',null,null,0,0)
      on conflict (user_id,word_id,content_revision) do update set
        status = case
          when public.vocabulary_learning_state.status = 'mastered' or excluded.status = 'mastered' then 'mastered'
          when public.vocabulary_learning_state.status = 'known' or excluded.status = 'known' then 'known'
          else public.vocabulary_learning_state.status end;

    elsif v_domain = 'custom_vocabulary' then
      if jsonb_typeof(v_payload->'english') is distinct from 'string'
        or jsonb_typeof(v_payload->'translation') is distinct from 'string'
        or length(btrim(v_payload->>'english')) not between 1 and 100
        or length(btrim(v_payload->>'translation')) not between 1 and 200
        or v_source_key is distinct from 'custom:' || lower(btrim(v_payload->>'english'))
        or (v_payload ? 'emoji' and jsonb_typeof(v_payload->'emoji') not in ('string','null'))
        or (v_payload ? 'ipa' and jsonb_typeof(v_payload->'ipa') not in ('string','null'))
        or length(coalesce(v_payload->>'emoji','')) > 32
        or length(coalesce(v_payload->>'ipa','')) > 120 then
        raise exception 'Invalid custom vocabulary payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_custom_vocabulary where user_id=v_user_id and word_key=v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.user_custom_vocabulary(user_id,word_key,english,translation,emoji,ipa)
      values (v_user_id,v_source_key,btrim(v_payload->>'english'),btrim(v_payload->>'translation'),
        nullif(v_payload->>'emoji',''),nullif(v_payload->>'ipa',''))
      on conflict (user_id,word_key) do nothing;

    elsif v_domain = 'legacy_srs_snapshot' then
      if v_payload->>'legacy_algorithm' is distinct from 'he-plus-box-v1'
        or jsonb_typeof(v_payload->'box') is distinct from 'number'
        or (v_payload->>'box')::integer < 0 or (v_payload->>'box')::integer > 5
        or jsonb_typeof(v_payload->'due_at') is distinct from 'string'
        or (v_payload->>'due_at')::timestamptz is null then
        raise exception 'Invalid legacy SRS snapshot' using errcode = '22023';
      end if;
      -- Keep the old schedule as an audit/recovery item only. It is NOT converted
      -- into the v51 1/10-minute SRS schedule because the algorithms differ.
      v_outcome := 'skipped';
      update public.account_import_items set reason_code = 'legacy_srs_algorithm_not_compatible'
      where id = v_item_id;

    elsif v_domain = 'story_progress' then
      if jsonb_typeof(v_payload->'content_revision') is distinct from 'string'
        or jsonb_typeof(v_payload->'status') is distinct from 'string'
        or v_payload->>'status' not in ('not_started','in_progress','completed')
        or jsonb_typeof(v_payload->'last_position') is distinct from 'number'
        or (v_payload->>'last_position')::integer < 0 then
        raise exception 'Invalid story progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_story_progress where user_id = v_user_id and story_id = v_source_key and content_revision = v_payload->>'content_revision') then
        v_outcome := 'merged';
      end if;
      insert into public.user_story_progress(user_id, story_id, content_revision, status, last_position, completed_at)
      values (v_user_id, v_source_key, v_payload->>'content_revision', v_payload->>'status',
        (v_payload->>'last_position')::integer, nullif(v_payload->>'completed_at','')::timestamptz)
      on conflict (user_id, story_id, content_revision) do update set
        status = case when excluded.status = 'completed' or public.user_story_progress.status = 'completed'
          then 'completed' when excluded.status = 'in_progress' or public.user_story_progress.status = 'in_progress'
          then 'in_progress' else 'not_started' end,
        last_position = greatest(public.user_story_progress.last_position, excluded.last_position),
        completed_at = coalesce(public.user_story_progress.completed_at, excluded.completed_at);

    elsif v_domain = 'dialogue_progress' then
      if jsonb_typeof(v_payload->'content_revision') is distinct from 'string'
        or jsonb_typeof(v_payload->'status') is distinct from 'string'
        or v_payload->>'status' not in ('not_started','in_progress','completed')
        or (v_payload ? 'best_score' and jsonb_typeof(v_payload->'best_score') <> 'null'
          and ((v_payload->>'best_score')::numeric < 0 or (v_payload->>'best_score')::numeric > 100))
        or (v_payload ? 'completion_count' and ((v_payload->>'completion_count')::integer < 0 or (v_payload->>'completion_count')::integer > 100000)) then
        raise exception 'Invalid dialogue progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_dialogue_progress where user_id = v_user_id and dialogue_id = v_source_key and content_revision = v_payload->>'content_revision') then
        v_outcome := 'merged';
      end if;
      insert into public.user_dialogue_progress(
        user_id, dialogue_id, content_revision, status, best_score, completion_count, completed_at
      ) values (
        v_user_id, v_source_key, v_payload->>'content_revision', v_payload->>'status',
        nullif(v_payload->>'best_score','')::numeric, coalesce((v_payload->>'completion_count')::integer,0),
        nullif(v_payload->>'completed_at','')::timestamptz
      )
      on conflict (user_id, dialogue_id, content_revision) do update set
        status = case when excluded.status = 'completed' or public.user_dialogue_progress.status = 'completed'
          then 'completed' when excluded.status = 'in_progress' or public.user_dialogue_progress.status = 'in_progress'
          then 'in_progress' else 'not_started' end,
        best_score = greatest(coalesce(public.user_dialogue_progress.best_score,0), coalesce(excluded.best_score,0)),
        completion_count = greatest(public.user_dialogue_progress.completion_count, excluded.completion_count),
        completed_at = coalesce(public.user_dialogue_progress.completed_at, excluded.completed_at);
    end if;

    update public.account_import_items
      set outcome = v_outcome
    where id = v_item_id;
    v_inserted := v_inserted + 1;
  end loop;

  if p_finalize then
    update public.account_import_batches
      set status = 'applied', completed_at = coalesce(completed_at, now()),
          summary = jsonb_build_object('items_seen', v_total, 'items_applied', v_inserted, 'items_replayed', v_skipped)
    where id = v_batch_id and user_id = v_user_id;
  end if;

  select status into v_status from public.account_import_batches
  where id = v_batch_id and user_id = v_user_id;
  select count(*)::integer into v_completed from public.account_import_items
  where batch_id = v_batch_id and user_id = v_user_id;

  return jsonb_build_object(
    'batch_id', v_batch_id,
    'status', v_status,
    'items_seen', v_total,
    'items_applied', v_inserted,
    'items_replayed', v_skipped,
    'items_recorded_total', v_completed
  );
end;
$lingivo_import$;

revoke all on function public.import_guest_snapshot(text, integer, jsonb, boolean) from public, anon;
grant execute on function public.import_guest_snapshot(text, integer, jsonb, boolean) to authenticated;
comment on function public.import_guest_snapshot(text, integer, jsonb, boolean)
  is 'Resumable, idempotent guest import for safe profile, preferences, lesson, vocabulary learning, favorites, story, dialogue and custom vocabulary data. Legacy SRS snapshots are retained for recovery but not activated under the different v51 schedule. Identity is auth.uid(); unverified economy balances, streaks, inventory and entitlements are not imported.';

        or v_payload->>'status' is distinct from 'completed'
        or jsonb_typeof(v_payload->'stars') is distinct from 'number'
        or (v_payload->>'stars')::numeric <> trunc((v_payload->>'stars')::numeric)
        or (v_payload->>'stars')::integer < 0 or (v_payload->>'stars')::integer > 3 then
        raise exception 'Invalid legacy lesson node payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.lesson_node_progress where user_id=v_user_id and node_id=v_source_key and content_revision='v51') then
        v_outcome := 'merged';
      end if;
      insert into public.lesson_node_progress(user_id,node_id,content_revision,status,stars)
      values (v_user_id,v_source_key,'v51','completed',(v_payload->>'stars')::smallint)
      on conflict (user_id,node_id,content_revision) do update set
        status = 'completed',
        stars = greatest(public.lesson_node_progress.stars, excluded.stars);

    elsif v_domain = 'favorite' then
      if length(v_source_key) > 200 then
        raise exception 'Invalid favorite key' using errcode = '22023';
      end if;
      if exists (select 1 from public.vocabulary_favorites where user_id = v_user_id and word_id = v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.vocabulary_favorites(user_id, word_id)
      values (v_user_id, v_source_key)
      on conflict (user_id, word_id) do nothing;

    elsif v_domain = 'content_favorite' then
      if v_payload->>'content_type' is distinct from 'story' and v_payload->>'content_type' is distinct from 'dialogue'
        or v_payload->>'content_revision' is distinct from 'v51' then
        raise exception 'Invalid content favorite payload' using errcode = '22023';
      end if;
      if exists (
        select 1 from public.user_content_favorites
        where user_id = v_user_id and content_type = v_payload->>'content_type'
          and content_id = v_source_key and content_revision = 'v51'
      ) then
        v_outcome := 'merged';
      end if;
      insert into public.user_content_favorites(user_id,content_type,content_id,content_revision)
      values (v_user_id,v_payload->>'content_type',v_source_key,'v51')
      on conflict do nothing;

    elsif v_domain = 'vocabulary_learning' then
      if v_payload->>'content_revision' is distinct from 'v51'
        or (v_payload->>'status' is distinct from 'known' and v_payload->>'status' is distinct from 'mastered') then
        raise exception 'Invalid vocabulary learning payload' using errcode = '22023';
      end if;
      if exists (
        select 1 from public.vocabulary_learning_state
        where user_id = v_user_id and word_id = v_source_key and content_revision = 'v51'
      ) then
        v_outcome := 'merged';
      end if;
      insert into public.vocabulary_learning_state(
        user_id,word_id,content_revision,status,first_seen_at,last_seen_at,correct_count,incorrect_count
      ) values (v_user_id,v_source_key,'v51',v_payload->>'status',null,null,0,0)
      on conflict (user_id,word_id,content_revision) do update set
        status = case
          when public.vocabulary_learning_state.status = 'mastered' or excluded.status = 'mastered' then 'mastered'
          when public.vocabulary_learning_state.status = 'known' or excluded.status = 'known' then 'known'
          else public.vocabulary_learning_state.status end;

    elsif v_domain = 'custom_vocabulary' then
      if jsonb_typeof(v_payload->'english') is distinct from 'string'
        or jsonb_typeof(v_payload->'translation') is distinct from 'string'
        or length(btrim(v_payload->>'english')) not between 1 and 100
        or length(btrim(v_payload->>'translation')) not between 1 and 200
        or v_source_key is distinct from 'custom:' || lower(btrim(v_payload->>'english'))
        or (v_payload ? 'emoji' and jsonb_typeof(v_payload->'emoji') not in ('string','null'))
        or (v_payload ? 'ipa' and jsonb_typeof(v_payload->'ipa') not in ('string','null'))
        or length(coalesce(v_payload->>'emoji','')) > 32
        or length(coalesce(v_payload->>'ipa','')) > 120 then
        raise exception 'Invalid custom vocabulary payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_custom_vocabulary where user_id=v_user_id and word_key=v_source_key) then
        v_outcome := 'merged';
      end if;
      insert into public.user_custom_vocabulary(user_id,word_key,english,translation,emoji,ipa)
      values (v_user_id,v_source_key,btrim(v_payload->>'english'),btrim(v_payload->>'translation'),
        nullif(v_payload->>'emoji',''),nullif(v_payload->>'ipa',''))
      on conflict (user_id,word_key) do nothing;

    elsif v_domain = 'legacy_srs_snapshot' then
      if v_payload->>'legacy_algorithm' is distinct from 'he-plus-box-v1'
        or jsonb_typeof(v_payload->'box') is distinct from 'number'
        or (v_payload->>'box')::integer < 0 or (v_payload->>'box')::integer > 5
        or jsonb_typeof(v_payload->'due_at') is distinct from 'string'
        or (v_payload->>'due_at')::timestamptz is null then
        raise exception 'Invalid legacy SRS snapshot' using errcode = '22023';
      end if;
      -- Keep the old schedule as an audit/recovery item only. It is NOT converted
      -- into the v51 1/10-minute SRS schedule because the algorithms differ.
      v_outcome := 'skipped';
      update public.account_import_items set reason_code = 'legacy_srs_algorithm_not_compatible'
      where id = v_item_id;

    elsif v_domain = 'story_progress' then
      if jsonb_typeof(v_payload->'content_revision') is distinct from 'string'
        or jsonb_typeof(v_payload->'status') is distinct from 'string'
        or v_payload->>'status' not in ('not_started','in_progress','completed')
        or jsonb_typeof(v_payload->'last_position') is distinct from 'number'
        or (v_payload->>'last_position')::integer < 0 then
        raise exception 'Invalid story progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_story_progress where user_id = v_user_id and story_id = v_source_key and content_revision = v_payload->>'content_revision') then
        v_outcome := 'merged';
      end if;
      insert into public.user_story_progress(user_id, story_id, content_revision, status, last_position, completed_at)
      values (v_user_id, v_source_key, v_payload->>'content_revision', v_payload->>'status',
        (v_payload->>'last_position')::integer, nullif(v_payload->>'completed_at','')::timestamptz)
      on conflict (user_id, story_id, content_revision) do update set
        status = case when excluded.status = 'completed' or public.user_story_progress.status = 'completed'
          then 'completed' when excluded.status = 'in_progress' or public.user_story_progress.status = 'in_progress'
          then 'in_progress' else 'not_started' end,
        last_position = greatest(public.user_story_progress.last_position, excluded.last_position),
        completed_at = coalesce(public.user_story_progress.completed_at, excluded.completed_at);

    elsif v_domain = 'dialogue_progress' then
      if jsonb_typeof(v_payload->'content_revision') is distinct from 'string'
        or jsonb_typeof(v_payload->'status') is distinct from 'string'
        or v_payload->>'status' not in ('not_started','in_progress','completed')
        or (v_payload ? 'best_score' and jsonb_typeof(v_payload->'best_score') <> 'null'
          and ((v_payload->>'best_score')::numeric < 0 or (v_payload->>'best_score')::numeric > 100))
        or (v_payload ? 'completion_count' and ((v_payload->>'completion_count')::integer < 0 or (v_payload->>'completion_count')::integer > 100000)) then
        raise exception 'Invalid dialogue progress import payload' using errcode = '22023';
      end if;
      if exists (select 1 from public.user_dialogue_progress where user_id = v_user_id and dialogue_id = v_source_key and content_revision = v_payload->>'content_revision') then
        v_outcome := 'merged';
      end if;
      insert into public.user_dialogue_progress(
        user_id, dialogue_id, content_revision, status, best_score, completion_count, completed_at
      ) values (
        v_user_id, v_source_key, v_payload->>'content_revision', v_payload->>'status',
        nullif(v_payload->>'best_score','')::numeric, coalesce((v_payload->>'completion_count')::integer,0),
        nullif(v_payload->>'completed_at','')::timestamptz
      )
      on conflict (user_id, dialogue_id, content_revision) do update set
        status = case when excluded.status = 'completed' or public.user_dialogue_progress.status = 'completed'
          then 'completed' when excluded.status = 'in_progress' or public.user_dialogue_progress.status = 'in_progress'
          then 'in_progress' else 'not_started' end,
        best_score = greatest(coalesce(public.user_dialogue_progress.best_score,0), coalesce(excluded.best_score,0)),
        completion_count = greatest(public.user_dialogue_progress.completion_count, excluded.completion_count),
        completed_at = coalesce(public.user_dialogue_progress.completed_at, excluded.completed_at);
    end if;

    update public.account_import_items
      set outcome = v_outcome
    where id = v_item_id;
    v_inserted := v_inserted + 1;
  end loop;

  if p_finalize then
    update public.account_import_batches
      set status = 'applied', completed_at = coalesce(completed_at, now()),
          summary = jsonb_build_object('items_seen', v_total, 'items_applied', v_inserted, 'items_replayed', v_skipped)
    where id = v_batch_id and user_id = v_user_id;
  end if;

  select status into v_status from public.account_import_batches
  where id = v_batch_id and user_id = v_user_id;
  select count(*)::integer into v_completed from public.account_import_items
  where batch_id = v_batch_id and user_id = v_user_id;

  return jsonb_build_object(
    'batch_id', v_batch_id,
    'status', v_status,
    'items_seen', v_total,
    'items_applied', v_inserted,
    'items_replayed', v_skipped,
    'items_recorded_total', v_completed
  );
end;
$lingivo_import$;

revoke all on function public.import_guest_snapshot(text, integer, jsonb, boolean) from public, anon;
grant execute on function public.import_guest_snapshot(text, integer, jsonb, boolean) to authenticated;
comment on function public.import_guest_snapshot(text, integer, jsonb, boolean)
  is 'Resumable, idempotent guest import for safe profile, preferences, lesson, vocabulary learning, favorites, story, dialogue and custom vocabulary data. Legacy SRS snapshots are retained for recovery but not activated under the different v51 schedule. Identity is auth.uid(); unverified economy balances, streaks, inventory and entitlements are not imported.';
