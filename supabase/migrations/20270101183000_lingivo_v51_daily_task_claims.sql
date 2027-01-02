-- Trusted v51 daily-task evidence and claims.
-- XP is derived from the server-only XP ledger, card reviews from persisted
-- review events, and study minutes only from server-recorded activity seconds.
create or replace function public.claim_v51_daily_task(
  p_user_id uuid,
  p_task_id text,
  p_operation_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_daily_task$
declare
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_time_zone text := 'UTC';
  v_local_date date;
  v_day_start timestamptz;
  v_day_end timestamptz;
  v_progress numeric(12,3) := 0;
  v_goal numeric(12,3);
  v_existing public.reward_claims%rowtype;
  v_reward jsonb;
  v_status text;
begin
  if p_user_id is null or p_operation_id is null or p_task_id is null
    or p_task_id not in ('xp','cd','mn') then
    raise exception 'Invalid daily task claim payload' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':daily-task:' || p_task_id, 0)
  );

  select coalesce(nullif(pg_catalog.btrim(time_zone), ''), 'UTC')
    into v_time_zone
  from public.user_preferences
  where user_id = p_user_id;
  if not found then v_time_zone := 'UTC'; end if;

  begin
    v_local_date := (v_now at time zone v_time_zone)::date;
    v_day_start := v_local_date::timestamp at time zone v_time_zone;
    v_day_end := (v_local_date + 1)::timestamp at time zone v_time_zone;
  exception when invalid_parameter_value then
    v_time_zone := 'UTC';
    v_local_date := (v_now at time zone 'UTC')::date;
    v_day_start := v_local_date::timestamp at time zone 'UTC';
    v_day_end := (v_local_date + 1)::timestamp at time zone 'UTC';
  end;

  if p_task_id = 'xp' then
    v_goal := 30;
    select coalesce(sum(amount), 0)::numeric
      into v_progress
    from public.xp_ledger
    where user_id = p_user_id and amount > 0
      and created_at >= v_day_start and created_at < v_day_end;
  elsif p_task_id = 'cd' then
    v_goal := 5;
    select count(*)::numeric
      into v_progress
    from public.vocabulary_review_events
    where user_id = p_user_id
      and reviewed_at >= v_day_start and reviewed_at < v_day_end;
  else
    v_goal := 300;
    select coalesce(sum(active_seconds), 0)::numeric
      into v_progress
    from public.user_activity_days
    where user_id = p_user_id and local_date = v_local_date;
  end if;

  v_status := case when v_progress >= v_goal then 'completed'
                   when v_progress > 0 then 'in_progress'
                   else 'available' end;

  insert into public.daily_task_progress(
    user_id, task_id, task_date, time_zone, progress_value, status
  ) values (
    p_user_id, p_task_id, v_local_date, v_time_zone, v_progress, v_status
  )
  on conflict (user_id, task_id, task_date) do update set
    time_zone = excluded.time_zone,
    progress_value = greatest(public.daily_task_progress.progress_value, excluded.progress_value),
    status = case
      when public.daily_task_progress.status = 'claimed' then 'claimed'
      when excluded.progress_value >= v_goal then 'completed'
      when excluded.progress_value > 0 then 'in_progress'
      else 'available'
    end,
    updated_at = v_now;

  select * into v_existing
  from public.reward_claims
  where user_id = p_user_id
    and reward_type = 'daily_task'
    and reward_id = p_task_id
    and claim_period = v_local_date;

  if found then
    update public.daily_task_progress
    set status = 'claimed', claimed_at = coalesce(claimed_at, v_existing.claimed_at), updated_at = v_now
    where user_id = p_user_id and task_id = p_task_id and task_date = v_local_date;
    return pg_catalog.jsonb_build_object(
      'task_id', p_task_id, 'task_date', v_local_date,
      'progress', v_progress, 'goal', v_goal,
      'status', 'claimed', 'already_claimed', true
    );
  end if;

  if v_progress < v_goal then
    return pg_catalog.jsonb_build_object(
      'task_id', p_task_id, 'task_date', v_local_date,
      'progress', v_progress, 'goal', v_goal,
      'status', v_status, 'already_claimed', false
    );
  end if;

  v_reward := public.apply_economy_reward(
    p_user_id,
    'daily_task',
    p_task_id,
    v_local_date,
    0,
    10,
    '{}'::jsonb,
    p_operation_id,
    'daily_task',
    p_task_id,
    'v51_daily_task_claim'
  );

  update public.daily_task_progress
  set status = 'claimed', claimed_at = v_now, updated_at = v_now
  where user_id = p_user_id and task_id = p_task_id and task_date = v_local_date;

  return pg_catalog.jsonb_build_object(
    'task_id', p_task_id, 'task_date', v_local_date,
    'progress', v_progress, 'goal', v_goal,
    'status', 'claimed', 'already_claimed', false,
    'reward', v_reward
  );
end;
$lingivo_daily_task$;

revoke all on function public.claim_v51_daily_task(uuid,text,uuid)
  from public, anon, authenticated;
grant execute on function public.claim_v51_daily_task(uuid,text,uuid) to service_role;
comment on function public.claim_v51_daily_task(uuid,text,uuid) is
  'Claims one of the three v51 daily tasks from server-verifiable XP, review-event, or activity-second evidence; grants exactly 10 coins atomically. Study-minute evidence must be populated by server-measured sessions.';
