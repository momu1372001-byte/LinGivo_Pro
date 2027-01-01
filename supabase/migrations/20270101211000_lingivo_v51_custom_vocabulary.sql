-- User-created v51 vocabulary is persisted by a trusted Edge Function.
-- The browser may read its own entries but cannot insert or mutate them directly.
create table public.user_custom_vocabulary (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  word text not null check (length(btrim(word)) between 1 and 80),
  translation text not null check (length(btrim(translation)) between 1 and 120),
  normalized_word text generated always as (pg_catalog.lower(pg_catalog.btrim(word))) stored,
  created_at timestamptz not null default clock_timestamp(),
  unique(user_id, normalized_word)
);
create index user_custom_vocabulary_user_created_idx
  on public.user_custom_vocabulary(user_id, created_at desc);
alter table public.user_custom_vocabulary enable row level security;
revoke all on table public.user_custom_vocabulary from anon, authenticated;
grant select on table public.user_custom_vocabulary to authenticated;
grant all on table public.user_custom_vocabulary to service_role;
create policy user_custom_vocabulary_select_own on public.user_custom_vocabulary
  for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.create_v51_custom_vocabulary_word(
  p_user_id uuid,
  p_word text,
  p_translation text,
  p_operation_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_custom_word$
declare
  v_request jsonb;
  v_receipt jsonb;
  v_word_id uuid;
  v_created boolean := false;
  v_word_count integer := 0;
  v_achievement_unlocked boolean := false;
  v_reward jsonb;
  v_response jsonb;
  v_result jsonb;
begin
  if p_user_id is null or p_operation_id is null
    or p_word is null or pg_catalog.length(pg_catalog.btrim(p_word)) not between 1 and 80
    or p_translation is null or pg_catalog.length(pg_catalog.btrim(p_translation)) not between 1 and 120 then
    raise exception 'Invalid custom vocabulary word' using errcode = '22023';
  end if;

  v_request := pg_catalog.jsonb_build_object(
    'word',pg_catalog.btrim(p_word),
    'translation',pg_catalog.btrim(p_translation)
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':custom-word:' || p_operation_id::text,0)
  );

  select result into v_receipt from public.user_operation_receipts
  where user_id=p_user_id and operation_id=p_operation_id;
  if found then
    if v_receipt->'request' is distinct from v_request then
      raise exception 'Custom vocabulary operation id was reused with different data' using errcode = '22023';
    end if;
    return v_receipt->'response' || pg_catalog.jsonb_build_object('already_applied',true);
  end if;

  insert into public.user_custom_vocabulary(user_id,word,translation)
  values(p_user_id,pg_catalog.btrim(p_word),pg_catalog.btrim(p_translation))
  on conflict(user_id,normalized_word) do nothing
  returning id into v_word_id;
  v_created := found;

  if not v_created then
    select id into v_word_id from public.user_custom_vocabulary
    where user_id=p_user_id
      and normalized_word=pg_catalog.lower(pg_catalog.btrim(p_word));
  end if;

  select count(*)::integer into v_word_count
  from public.user_custom_vocabulary where user_id=p_user_id;

  if v_word_count>=3 then
    insert into public.user_achievements(user_id,achievement_id,achievement_revision,metadata)
    values(p_user_id,'cw3','v51',pg_catalog.jsonb_build_object(
      'source','custom_vocabulary','custom_word_count',v_word_count
    ))
    on conflict(user_id,achievement_id,achievement_revision) do nothing;
    v_achievement_unlocked := found;
    if v_achievement_unlocked then
      v_reward := public.apply_economy_reward(
        p_user_id,'achievement','cw3',null,0,10,'{}'::jsonb,
        p_operation_id,'achievement','cw3','v51_custom_vocabulary_achievement'
      );
    end if;
  end if;

  v_response := pg_catalog.jsonb_build_object(
    'word',pg_catalog.jsonb_build_object(
      'id',v_word_id,'word',pg_catalog.btrim(p_word),'translation',pg_catalog.btrim(p_translation)
    ),
    'created',v_created,
    'word_count',v_word_count,
    'achievement_unlocked',v_achievement_unlocked,
    'reward',v_reward,
    'already_applied',false
  );
  v_result := pg_catalog.jsonb_build_object('request',v_request,'response',v_response);
  insert into public.user_operation_receipts(user_id,operation_id,operation_type,result)
  values(p_user_id,p_operation_id,'custom_vocabulary_word',v_result);

  return v_response;
end;
$lingivo_custom_word$;

revoke all on function public.create_v51_custom_vocabulary_word(uuid,text,text,uuid)
  from public,anon,authenticated;
grant execute on function public.create_v51_custom_vocabulary_word(uuid,text,text,uuid)
  to service_role;
