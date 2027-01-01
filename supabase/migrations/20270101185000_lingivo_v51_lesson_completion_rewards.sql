-- Server-only orchestration for the deterministic v51 lesson completion reward.
-- The Edge Function supplies answer counts and combo evidence only after validating
-- every answer against the server-side lesson answer key.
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
  v_coins integer;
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
  where user_id=p_user_id
    and reward_type='lesson_completion'
    and reward_id=p_lesson_id
    and claim_period is null;

  v_score := pg_catalog.round((p_correct_count::numeric * 100) / p_question_count)::integer;
  v_stars := case when v_score >= 100 then 3 when v_score >= 80 then 2 else 1 end;
  v_xp := (p_correct_count * 10) + case when v_score = 100 then 10 else 0 end + p_combo_bonus;
  v_coins := 5 + (v_stars * 2) + case when p_best_combo >= 5 then 3 else 0 end;

  if found then
    return pg_catalog.jsonb_build_object(
      'reward_type','lesson_completion','lesson_id',p_lesson_id,
      'score',v_score,'stars',v_stars,'xp',0,'coins',0,
      'already_claimed',true
    );
  end if;

  v_reward := public.apply_economy_reward(
    p_user_id,
    'lesson_completion',
    p_lesson_id,
    null,
    v_xp,
    v_coins,
    '{}'::jsonb,
    p_operation_id,
    'lesson',
    p_lesson_id,
    'v51_lesson_completion'
  );

  return pg_catalog.jsonb_build_object(
    'reward_type','lesson_completion','lesson_id',p_lesson_id,
    'score',v_score,'stars',v_stars,'xp',v_xp,'coins',v_coins,
    'already_claimed',false,'ledger_result',v_reward
  );
end;
$lingivo_lesson_reward$;

revoke all on function public.grant_v51_lesson_completion_reward(uuid,text,integer,integer,integer,integer,uuid)
  from public,anon,authenticated;
grant execute on function public.grant_v51_lesson_completion_reward(uuid,text,integer,integer,integer,integer,uuid)
  to service_role;
