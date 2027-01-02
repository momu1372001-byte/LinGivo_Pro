-- Server-authoritative v51 Premium lesson XP and mystery-chest rewards.
-- Premium status is derived only from trusted, currently-valid entitlements.
create or replace function public.grant_v51_lesson_completion_reward(
  p_user_id uuid,
  p_lesson_id text,
  p_correct_count integer,
  p_question_count integer,
  p_best_combo integer,
  p_combo_bonus integer,
  p_operation_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_lesson_reward$
declare
  v_score integer;
  v_stars integer;
  v_xp integer;
  v_base_xp integer;
  v_coins integer;
  v_premium boolean := false;
  v_already_claimed boolean := false;
  v_existing public.reward_claims%rowtype;
  v_reward jsonb;
begin
  if p_user_id is null or p_operation_id is null
    or nullif(pg_catalog.btrim(p_lesson_id),'') is null
    or p_question_count < 1 or p_question_count > 100
    or p_correct_count < 0 or p_correct_count > p_question_count
    or p_best_combo < 0 or p_best_combo > p_question_count
    or p_combo_bonus < 0 or p_combo_bonus > p_question_count * 5 then
    raise exception 'Invalid lesson reward payload' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':lesson-reward:' || p_lesson_id,0)
  );

  select * into v_existing
  from public.reward_claims
  where user_id=p_user_id and reward_type='lesson_completion'
    and reward_id=p_lesson_id and claim_period is null;
  v_already_claimed := found;

  v_score := pg_catalog.round((p_correct_count::numeric * 100) / p_question_count)::integer;
  v_stars := case when v_score >= 100 then 3 when v_score >= 80 then 2 else 1 end;
  v_base_xp := (p_correct_count * 10) + case when v_score = 100 then 10 else 0 end + p_combo_bonus;

  select exists (
    select 1 from public.user_entitlements
    where user_id=p_user_id and entitlement_key='premium' and status='active'
      and valid_from <= pg_catalog.clock_timestamp()
      and (valid_until is null or valid_until > pg_catalog.clock_timestamp())
  ) into v_premium;
  v_xp := case when v_premium then pg_catalog.round(v_base_xp * 1.5)::integer else v_base_xp end;
  v_coins := 5 + (v_stars * 2) + case when p_best_combo >= 5 then 3 else 0 end;

  if v_already_claimed then
    return pg_catalog.jsonb_build_object(
      'reward_type','lesson_completion','lesson_id',p_lesson_id,
      'score',v_score,'stars',v_stars,'xp',0,'coins',0,
      'premium_multiplier_applied',v_premium,'already_claimed',true
    );
  end if;

  v_reward := public.apply_economy_reward(
    p_user_id,'lesson_completion',p_lesson_id,null,v_xp,v_coins,'{}'::jsonb,
    p_operation_id,'lesson',p_lesson_id,'v51_lesson_completion'
  );

  return pg_catalog.jsonb_build_object(
    'reward_type','lesson_completion','lesson_id',p_lesson_id,
    'score',v_score,'stars',v_stars,'xp',v_xp,'base_xp',v_base_xp,
    'coins',v_coins,'premium_multiplier_applied',v_premium,
    'already_claimed',false,'ledger_result',v_reward
  );
end;
$lingivo_lesson_reward$;

revoke all on function public.grant_v51_lesson_completion_reward(uuid,text,integer,integer,integer,integer,uuid)
  from public,anon,authenticated;
grant execute on function public.grant_v51_lesson_completion_reward(uuid,text,integer,integer,integer,integer,uuid)
  to service_role;

create or replace function public.claim_v51_mystery_chest(
  p_user_id uuid,
  p_operation_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_mystery_chest$
declare
  v_chest_no integer;
  v_completed integer;
  v_roll integer;
  v_xp integer := 0;
  v_coins integer := 0;
  v_inventory jsonb := '{}'::jsonb;
  v_premium boolean := false;
  v_reward jsonb;
  v_existing public.reward_claims%rowtype;
begin
  if p_user_id is null or p_operation_id is null then
    raise exception 'Invalid mystery chest claim payload' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':v51-mystery-chest',0)
  );

  select * into v_existing
  from public.reward_claims
  where user_id=p_user_id and idempotency_key=p_operation_id;
  if found then
    if v_existing.reward_type <> 'mystery_chest' then
      raise exception 'Mystery chest operation id was already used for another reward' using errcode = '22023';
    end if;
    return pg_catalog.jsonb_build_object(
      'status','claimed','already_claimed',true,
      'reward',v_existing.metadata->'request'
    );
  end if;

  select count(*)::integer into v_completed
  from public.reward_claims
  where user_id=p_user_id and reward_type='lesson_completion' and claim_period is null;

  select count(*)::integer + 1 into v_chest_no
  from public.reward_claims
  where user_id=p_user_id and reward_type='mystery_chest' and claim_period is null;

  if v_completed < v_chest_no * 4 then
    return pg_catalog.jsonb_build_object(
      'status','in_progress','completed_lessons',v_completed,
      'required_lessons',v_chest_no * 4,'chest_number',v_chest_no
    );
  end if;

  select * into v_existing
  from public.reward_claims
  where user_id=p_user_id and reward_type='mystery_chest'
    and reward_id='v51-chest-' || v_chest_no and claim_period is null;
  if found then
    return pg_catalog.jsonb_build_object(
      'status','claimed','chest_number',v_chest_no,
      'already_claimed',true,'reward',v_existing.metadata->'request'
    );
  end if;

  v_roll := pg_catalog.floor(pg_catalog.random() * 100)::integer;
  if v_roll < 1 then
    v_coins := 250;
    v_inventory := '{"hints":3,"shield":2}'::jsonb;
  elsif v_roll < 5 or (v_chest_no % 5 = 0 and v_roll < 15) then
    v_coins := 120;
    v_inventory := '{"hints":5}'::jsonb;
  elsif v_roll < 20 then
    v_xp := 30 + pg_catalog.floor(pg_catalog.random() * 31)::integer;
  elsif v_roll < 32 then
    v_inventory := '{"shield":1}'::jsonb;
  elsif v_roll < 52 then
    v_inventory := pg_catalog.jsonb_build_object('hints',2 + pg_catalog.floor(pg_catalog.random() * 2)::integer);
  else
    v_coins := 20 + pg_catalog.floor(pg_catalog.random() * 26)::integer + case when v_chest_no < 10 then v_chest_no else 10 end * 2;
  end if;

  select exists (
    select 1 from public.user_entitlements
    where user_id=p_user_id and entitlement_key='premium' and status='active'
      and valid_from <= pg_catalog.clock_timestamp()
      and (valid_until is null or valid_until > pg_catalog.clock_timestamp())
  ) into v_premium;
  if v_premium then v_coins := v_coins * 2; end if;

  v_reward := public.apply_economy_reward(
    p_user_id,'mystery_chest','v51-chest-' || v_chest_no,null,
    v_xp,v_coins,v_inventory,p_operation_id,
    'mystery_chest','v51-chest-' || v_chest_no,'v51_mystery_chest'
  );

  return pg_catalog.jsonb_build_object(
    'status','claimed','chest_number',v_chest_no,
    'already_claimed',false,'premium_double_coins',v_premium,
    'reward',v_reward
  );
end;
$lingivo_mystery_chest$;

revoke all on function public.claim_v51_mystery_chest(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.claim_v51_mystery_chest(uuid,uuid)
  to service_role;
