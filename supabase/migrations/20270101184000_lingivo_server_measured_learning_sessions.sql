-- Server-measured active learning sessions. Browser clients can request a
-- session, but only the Edge Function's service role can advance its clock.
create table public.learning_sessions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  context_type text not null check (context_type in ('lesson','story','dialogue','review')),
  context_id text not null check (length(btrim(context_id)) between 1 and 200),
  status text not null default 'active' check (status in ('active','completed','abandoned')),
  started_at timestamptz not null default clock_timestamp(),
  last_heartbeat_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz,
  active_seconds integer not null default 0 check (active_seconds between 0 and 3600),
  created_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= started_at)
);
create index learning_sessions_user_started_idx
  on public.learning_sessions(user_id, started_at desc);
alter table public.learning_sessions enable row level security;
revoke all on table public.learning_sessions from anon, authenticated;
grant select on table public.learning_sessions to authenticated;
grant all on table public.learning_sessions to service_role;
create policy learning_sessions_select_own on public.learning_sessions
  for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.start_learning_session(
  p_user_id uuid,
  p_session_id uuid,
  p_context_type text,
  p_context_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_session_start$
declare
  v_row public.learning_sessions%rowtype;
begin
  if p_user_id is null or p_session_id is null
    or p_context_type not in ('lesson','story','dialogue','review')
    or nullif(pg_catalog.btrim(p_context_id), '') is null
    or pg_catalog.length(p_context_id) > 200 then
    raise exception 'Invalid learning session payload' using errcode = '22023';
  end if;

  insert into public.learning_sessions(id,user_id,context_type,context_id)
  values (p_session_id,p_user_id,p_context_type,p_context_id)
  on conflict (id) do nothing;

  select * into v_row from public.learning_sessions where id=p_session_id;
  if v_row.user_id is distinct from p_user_id
    or v_row.context_type is distinct from p_context_type
    or v_row.context_id is distinct from p_context_id then
    raise exception 'Learning session id belongs to another context' using errcode = '22023';
  end if;

  return pg_catalog.jsonb_build_object('session_id',v_row.id,'status',v_row.status);
end;
$lingivo_session_start$;

create or replace function public.heartbeat_learning_session(
  p_user_id uuid,
  p_session_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_session_heartbeat$
declare
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_row public.learning_sessions%rowtype;
  v_time_zone text := 'UTC';
  v_local_date date;
  v_elapsed integer;
  v_delta integer := 0;
begin
  if p_user_id is null or p_session_id is null then
    raise exception 'Invalid learning session identity' using errcode = '22023';
  end if;

  select * into v_row
  from public.learning_sessions
  where id=p_session_id and user_id=p_user_id
  for update;
  if not found then raise exception 'Learning session not found' using errcode = 'P0002'; end if;
  if v_row.status <> 'active' then
    return pg_catalog.jsonb_build_object('session_id',p_session_id,'active_seconds_delta',0,'active_seconds_total',v_row.active_seconds,'status',v_row.status);
  end if;

  v_elapsed := greatest(0, floor(extract(epoch from (v_now-v_row.last_heartbeat_at)))::integer);
  if v_elapsed between 15 and 75 then
    v_delta := least(v_elapsed,60,greatest(0,3600-v_row.active_seconds));
  end if;

  select coalesce(nullif(pg_catalog.btrim(time_zone),''),'UTC')
    into v_time_zone from public.user_preferences where user_id=p_user_id;
  if not found then v_time_zone := 'UTC'; end if;
  begin
    v_local_date := (v_now at time zone v_time_zone)::date;
  exception when invalid_parameter_value then
    v_time_zone := 'UTC';
    v_local_date := (v_now at time zone 'UTC')::date;
  end;

  update public.learning_sessions
  set last_heartbeat_at=v_now, active_seconds=active_seconds+v_delta
  where id=p_session_id;

  if v_delta > 0 then
    insert into public.user_activity_days(user_id,local_date,time_zone,active_seconds)
    values (p_user_id,v_local_date,v_time_zone,v_delta)
    on conflict (user_id,local_date) do update set
      time_zone=excluded.time_zone,
      active_seconds=public.user_activity_days.active_seconds+excluded.active_seconds,
      updated_at=v_now;
  end if;

  return pg_catalog.jsonb_build_object(
    'session_id',p_session_id,
    'active_seconds_delta',v_delta,
    'active_seconds_total',v_row.active_seconds+v_delta,
    'status','active'
  );
end;
$lingivo_session_heartbeat$;

create or replace function public.end_learning_session(
  p_user_id uuid,
  p_session_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_session_end$
declare
  v_result jsonb;
  v_row public.learning_sessions%rowtype;
begin
  v_result := public.heartbeat_learning_session(p_user_id,p_session_id);
  update public.learning_sessions
  set status='completed',ended_at=pg_catalog.clock_timestamp()
  where id=p_session_id and user_id=p_user_id and status='active';
  select * into v_row from public.learning_sessions where id=p_session_id and user_id=p_user_id;
  return pg_catalog.jsonb_build_object(
    'session_id',p_session_id,'status',v_row.status,
    'active_seconds_total',v_row.active_seconds,
    'active_seconds_delta',coalesce((v_result->>'active_seconds_delta')::integer,0)
  );
end;
$lingivo_session_end$;

revoke all on function public.start_learning_session(uuid,uuid,text,text) from public,anon,authenticated;
revoke all on function public.heartbeat_learning_session(uuid,uuid) from public,anon,authenticated;
revoke all on function public.end_learning_session(uuid,uuid) from public,anon,authenticated;
grant execute on function public.start_learning_session(uuid,uuid,text,text) to service_role;
grant execute on function public.heartbeat_learning_session(uuid,uuid) to service_role;
grant execute on function public.end_learning_session(uuid,uuid) to service_role;
