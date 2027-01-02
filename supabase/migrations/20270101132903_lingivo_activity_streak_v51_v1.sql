-- Activity and streak rules traced from Lingivo v51:
-- 1) streak advances at most once per learner-local day;
-- 2) consecutive local days extend the streak;
-- 3) after a gap, one owned shield preserves the streak (v51 behavior);
-- 4) lesson completions appear in the 30-day activity calendar;
-- 5) review completions can advance streaks but do not mark the v51 lesson-day calendar.
create table public.user_streak_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  current_streak integer not null default 0 check (current_streak >= 0),
  longest_streak integer not null default 0 check (longest_streak >= current_streak),
  last_active_date date,
  updated_at timestamptz not null default now()
);

alter table public.user_streak_state enable row level security;
revoke all on table public.user_streak_state from anon, authenticated;
grant select on table public.user_streak_state to authenticated;
grant all on table public.user_streak_state to service_role;
create policy user_streak_state_select_own
  on public.user_streak_state for select to authenticated
  using ((select auth.uid()) = user_id);
create trigger user_streak_state_set_updated_at
  before update on public.user_streak_state
  for each row execute function public.set_updated_at();

create or replace function public.record_learning_activity(
  p_user_id uuid,
  p_activity_type text,
  p_source_id text,
  p_operation_id uuid,
  p_active_seconds integer default 0,
  p_xp_earned integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_activity$
declare
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_time_zone text := 'UTC';
  v_local_date date;
  v_request jsonb;
  v_existing jsonb;
  v_state public.user_streak_state%rowtype;
  v_streak integer;
  v_longest integer;
  v_shield_consumed boolean := false;
  v_activity_increment integer;
  v_result jsonb;
begin
  if p_user_id is null or p_operation_id is null or p_activity_type is null
    or p_activity_type not in ('lesson_completed', 'review_completed')
    or nullif(pg_catalog.btrim(p_source_id), '') is null
    or p_active_seconds is null or p_active_seconds < 0 or p_active_seconds > 86400
    or p_xp_earned is null or p_xp_earned < 0 or p_xp_earned > 100000 then
    raise exception 'Invalid learning activity payload' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':' || p_operation_id::text, 0)
  );

  select coalesce(nullif(pg_catalog.btrim(time_zone), ''), 'UTC')
    into v_time_zone
  from public.user_preferences
  where user_id = p_user_id;
  if not found then v_time_zone := 'UTC'; end if;

  begin
    v_local_date := (v_now at time zone v_time_zone)::date;
  exception when invalid_parameter_value then
    v_time_zone := 'UTC';
    v_local_date := (v_now at time zone 'UTC')::date;
  end;

  v_request := pg_catalog.jsonb_build_object(
    'activity_type', p_activity_type,
    'source_id', p_source_id,
    'active_seconds', p_active_seconds,
    'xp_earned', p_xp_earned
  );

  select result into v_existing
  from public.user_operation_receipts
  where user_id = p_user_id and operation_id = p_operation_id;

  if found then
    if v_existing -> 'request' is distinct from v_request then
      raise exception 'Activity operation id was reused with different data' using errcode = '22023';
    end if;
    return v_existing || pg_catalog.jsonb_build_object('already_applied', true);
  end if;

  insert into public.user_streak_state(user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;

  select * into v_state
  from public.user_streak_state
  where user_id = p_user_id
  for update;

  v_streak := v_state.current_streak;
  v_longest := v_state.longest_streak;

  if v_state.last_active_date is distinct from v_local_date then
    if v_state.last_active_date is null then
      v_streak := 1;
    elsif v_state.last_active_date = v_local_date - 1 then
      v_streak := v_state.current_streak + 1;
    else
      update public.user_inventory
      set quantity = quantity - 1,
          updated_at = v_now
      where user_id = p_user_id and item_id = 'shield' and quantity > 0
      returning true into v_shield_consumed;

      if coalesce(v_shield_consumed, false) then
        v_streak := v_state.current_streak + 1;
      else
        v_streak := 1;
      end if;
    end if;

    v_longest := greatest(v_longest, v_streak);
    update public.user_streak_state
    set current_streak = v_streak,
        longest_streak = v_longest,
        last_active_date = v_local_date,
        updated_at = v_now
    where user_id = p_user_id;
  end if;

  v_activity_increment := case when p_activity_type = 'lesson_completed' then 1 else 0 end;
  insert into public.user_activity_days(
    user_id, local_date, time_zone, active_seconds, xp_earned, activity_count, updated_at
  ) values (
    p_user_id, v_local_date, v_time_zone, p_active_seconds, p_xp_earned,
    v_activity_increment, v_now
  )
  on conflict (user_id, local_date) do update set
    time_zone = excluded.time_zone,
    active_seconds = public.user_activity_days.active_seconds + excluded.active_seconds,
    xp_earned = public.user_activity_days.xp_earned + excluded.xp_earned,
    activity_count = public.user_activity_days.activity_count + excluded.activity_count,
    updated_at = excluded.updated_at;

  v_result := pg_catalog.jsonb_build_object(
    'request', v_request,
    'local_date', v_local_date,
    'current_streak', v_streak,
    'longest_streak', v_longest,
    'shield_consumed', coalesce(v_shield_consumed, false),
    'activity_count_delta', v_activity_increment,
    'already_applied', false
  );

  insert into public.user_operation_receipts(user_id, operation_id, operation_type, result)
  values (p_user_id, p_operation_id, 'learning_activity', v_result);

  return v_result;
end;
$lingivo_activity$;

revoke all on function public.record_learning_activity(uuid, text, text, uuid, integer, integer)
  from public, anon, authenticated;
grant execute on function public.record_learning_activity(uuid, text, text, uuid, integer, integer)
  to service_role;
comment on function public.record_learning_activity(uuid, text, text, uuid, integer, integer)
  is 'Records authenticated-server learning activity using learner-local dates and the exact v51 once-per-day streak/shield behavior. Browser clients cannot call it directly.';
