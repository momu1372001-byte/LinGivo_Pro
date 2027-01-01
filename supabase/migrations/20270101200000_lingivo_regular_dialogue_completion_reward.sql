-- Distinguish regular dialogue-lesson completion from roleplay completion.
-- v51 regular dialogue lessons award five coins; roleplay completion awards
-- the base 20 XP and five coins. Both require a matching measured session.
create or replace function public.grant_v51_content_completion_reward(
  p_user_id uuid,
  p_context_type text,
  p_content_id text,
  p_session_id uuid,
  p_operation_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_content_reward$
declare
  v_session public.learning_sessions%rowtype;
  v_existing public.reward_claims%rowtype;
  v_reward jsonb;
  v_reward_type text;
  v_xp integer;
  v_coins integer := 5;
begin
  if p_user_id is null or p_session_id is null or p_operation_id is null
    or p_context_type is null or p_content_id is null
    or p_context_type not in ('story','dialogue')
    or nullif(pg_catalog.btrim(p_content_id),'') is null
    or pg_catalog.length(p_content_id) > 200 then
    raise exception 'Invalid content completion reward payload' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':' || p_context_type || ':' || p_content_id,0)
  );

  select * into v_session
  from public.learning_sessions
  where id=p_session_id and user_id=p_user_id
    and context_type=p_context_type and context_id=p_content_id;

  if not found or v_session.status <> 'completed' or v_session.active_seconds < 15 then
    raise exception 'A completed server-measured content session is required' using errcode = '42501';
  end if;

  if p_context_type='story' then
    v_reward_type := 'story_completion';
    v_xp := 15;
  elsif p_content_id like 'lesson:%' then
    v_reward_type := 'dialogue_lesson_completion';
    v_xp := 0;
  else
    v_reward_type := 'dialogue_completion';
    v_xp := 20;
  end if;

  select * into v_existing
  from public.reward_claims
  where user_id=p_user_id and reward_type=v_reward_type
    and reward_id=p_content_id and claim_period is null;
  if found then
    return pg_catalog.jsonb_build_object(
      'content_type',p_context_type,'content_id',p_content_id,
      'xp',0,'coins',0,'already_claimed',true
    );
  end if;

  v_reward := public.apply_economy_reward(
    p_user_id,
    v_reward_type,
    p_content_id,
    null,
    v_xp,
    v_coins,
    '{}'::jsonb,
    p_operation_id,
    p_context_type,
    p_content_id,
    'v51_' || v_reward_type
  );

  return pg_catalog.jsonb_build_object(
    'content_type',p_context_type,'content_id',p_content_id,
    'xp',v_xp,'coins',v_coins,'already_claimed',false,
    'ledger_result',v_reward
  );
end;
$lingivo_content_reward$;

revoke all on function public.grant_v51_content_completion_reward(uuid,text,text,uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.grant_v51_content_completion_reward(uuid,text,text,uuid,uuid)
  to service_role;
