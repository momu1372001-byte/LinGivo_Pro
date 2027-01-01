-- Reuse the existing user_custom_vocabulary table and its owner-only RLS.
-- Every supported write path (including the legacy authenticated RPC) now
-- records the v51 cw3 achievement and its one-time reward on the server.

create or replace function public.create_v51_custom_vocabulary_word(
  p_user_id uuid,
  p_word text,
  p_translation text,
  p_operation_id uuid,
  p_emoji text default null,
  p_ipa text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_custom_word$
declare
  v_request jsonb;
  v_receipt jsonb;
  v_word_key text;
  v_word_count integer := 0;
  v_existed boolean := false;
  v_created_at timestamptz;
  v_achievement_unlocked boolean := false;
  v_reward jsonb;
  v_response jsonb;
  v_result jsonb;
begin
  if p_user_id is null or p_operation_id is null
    or p_word is null or pg_catalog.length(pg_catalog.btrim(p_word)) not between 1 and 100
    or p_translation is null or pg_catalog.length(pg_catalog.btrim(p_translation)) not between 1 and 200
    or pg_catalog.length(coalesce(p_emoji,'')) > 32
    or pg_catalog.length(coalesce(p_ipa,'')) > 120 then
    raise exception 'Invalid custom vocabulary word' using errcode = '22023';
  end if;

  v_word_key := 'custom:' || pg_catalog.lower(pg_catalog.btrim(p_word));
  v_request := pg_catalog.jsonb_build_object(
    'word',pg_catalog.btrim(p_word),
    'translation',pg_catalog.btrim(p_translation),
    'emoji',p_emoji,
    'ipa',p_ipa
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':custom-vocabulary',0)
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

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':custom-word-key:' || v_word_key,0)
  );
  select exists(
    select 1 from public.user_custom_vocabulary
    where user_id=p_user_id and word_key=v_word_key
  ) into v_existed;

  insert into public.user_custom_vocabulary(user_id,word_key,english,translation,emoji,ipa)
  values(
    p_user_id,v_word_key,pg_catalog.btrim(p_word),pg_catalog.btrim(p_translation),
    nullif(p_emoji,''),nullif(p_ipa,'')
  )
  on conflict(user_id,word_key) do update set
    english=excluded.english,
    translation=excluded.translation,
    emoji=excluded.emoji,
    ipa=excluded.ipa
  returning created_at into v_created_at;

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
      'word_key',v_word_key,'english',pg_catalog.btrim(p_word),
      'translation',pg_catalog.btrim(p_translation),'emoji',nullif(p_emoji,''),
      'ipa',nullif(p_ipa,''),'created_at',v_created_at
    ),
    'created',not v_existed,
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

revoke all on function public.create_v51_custom_vocabulary_word(uuid,text,text,uuid,text,text)
  from public,anon,authenticated;
grant execute on function public.create_v51_custom_vocabulary_word(uuid,text,text,uuid,text,text)
  to service_role;

-- Preserve the pre-existing authenticated RPC contract while routing all
-- writes through the same server-side achievement and reward evaluator.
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
as $lingivo_legacy_custom_vocabulary$
declare
  v_user_id uuid := auth.uid();
  v_expected_key text;
  v_result jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  v_expected_key := 'custom:' || pg_catalog.lower(pg_catalog.btrim(coalesce(p_english,'')));
  if p_word_key is distinct from v_expected_key then
    raise exception 'Invalid custom vocabulary key' using errcode = '22023';
  end if;

  v_result := public.create_v51_custom_vocabulary_word(
    v_user_id,p_english,p_translation,gen_random_uuid(),p_emoji,p_ipa
  );
  return pg_catalog.jsonb_build_object(
    'word_key',v_result->'word'->>'word_key',
    'english',v_result->'word'->>'english',
    'translation',v_result->'word'->>'translation',
    'emoji',v_result->'word'->'emoji',
    'ipa',v_result->'word'->'ipa',
    'created_at',v_result->'word'->'created_at'
  );
end;
$lingivo_legacy_custom_vocabulary$;

revoke all on function public.upsert_user_custom_vocabulary(text,text,text,text,text)
  from public,anon;
grant execute on function public.upsert_user_custom_vocabulary(text,text,text,text,text)
  to authenticated;
