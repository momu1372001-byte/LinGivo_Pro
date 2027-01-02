-- Server-recorded content events make story and dialogue completion claims
-- depend on content actually being surfaced during the authenticated session.
create table public.learning_session_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.learning_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (event_type in ('story_page','dialogue_line','dialogue_quiz_answer','dialogue_turn')),
  event_key text not null check (length(btrim(event_key)) between 1 and 200),
  event_index integer not null check (event_index between 0 and 1000),
  created_at timestamptz not null default clock_timestamp(),
  unique (session_id,event_type,event_key)
);
create index learning_session_events_user_created_idx
  on public.learning_session_events(user_id,created_at desc);
alter table public.learning_session_events enable row level security;
revoke all on table public.learning_session_events from anon,authenticated;
grant select on table public.learning_session_events to authenticated;
grant all on table public.learning_session_events to service_role;
create policy learning_session_events_select_own on public.learning_session_events
  for select to authenticated using ((select auth.uid())=user_id);

create or replace function public.record_learning_session_event(
  p_user_id uuid,
  p_session_id uuid,
  p_event_type text,
  p_event_key text,
  p_event_index integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_session_event$
declare
  v_session public.learning_sessions%rowtype;
  v_existing public.learning_session_events%rowtype;
  v_event_id uuid;
begin
  if p_user_id is null or p_session_id is null
    or p_event_type not in ('story_page','dialogue_line','dialogue_quiz_answer','dialogue_turn')
    or nullif(pg_catalog.btrim(p_event_key),'') is null
    or pg_catalog.length(p_event_key)>200
    or p_event_index is null or p_event_index<0 or p_event_index>1000 then
    raise exception 'Invalid learning session event payload' using errcode = '22023';
  end if;

  select * into v_session from public.learning_sessions
  where id=p_session_id and user_id=p_user_id for update;
  if not found or v_session.status<>'active' then
    raise exception 'An active owned learning session is required' using errcode = '42501';
  end if;

  if not (
    (v_session.context_type='story' and p_event_type='story_page')
    or (v_session.context_type='dialogue' and v_session.context_id like 'lesson:%'
      and p_event_type in ('dialogue_line','dialogue_quiz_answer'))
    or (v_session.context_type='dialogue' and v_session.context_id not like 'lesson:%'
      and p_event_type='dialogue_turn')
  ) then
    raise exception 'Event type does not match the learning session context' using errcode = '22023';
  end if;

  select * into v_existing from public.learning_session_events
  where session_id=p_session_id and event_type=p_event_type and event_key=p_event_key;
  if found then
    return pg_catalog.jsonb_build_object(
      'event_id',v_existing.id,'event_type',p_event_type,
      'already_recorded',true
    );
  end if;

  insert into public.learning_session_events(session_id,user_id,event_type,event_key,event_index)
  values(p_session_id,p_user_id,p_event_type,p_event_key,p_event_index)
  returning id into v_event_id;

  return pg_catalog.jsonb_build_object(
    'event_id',v_event_id,'event_type',p_event_type,'already_recorded',false
  );
end;
$lingivo_session_event$;
revoke all on function public.record_learning_session_event(uuid,uuid,text,text,integer)
  from public,anon,authenticated;
grant execute on function public.record_learning_session_event(uuid,uuid,text,text,integer)
  to service_role;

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
  v_event_count integer := 0;
begin
  if p_user_id is null or p_session_id is null or p_operation_id is null
    or p_context_type is null or p_content_id is null
    or p_context_type not in ('story','dialogue')
    or nullif(pg_catalog.btrim(p_content_id),'') is null
    or pg_catalog.length(p_content_id)>200 then
    raise exception 'Invalid content completion reward payload' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':' || p_context_type || ':' || p_content_id,0)
  );

  select * into v_session from public.learning_sessions
  where id=p_session_id and user_id=p_user_id
    and context_type=p_context_type and context_id=p_content_id;

  if not found or v_session.status<>'completed' or v_session.active_seconds<15 then
    raise exception 'A completed server-measured content session is required' using errcode = '42501';
  end if;

  if p_context_type='story' then
    select count(*)::integer into v_event_count from public.learning_session_events
    where session_id=p_session_id and user_id=p_user_id and event_type='story_page';
    if v_event_count<1 then
      raise exception 'At least one server-recorded story page is required' using errcode = '42501';
    end if;
    v_reward_type:='story_completion';
    v_xp:=15;
  elsif p_content_id like 'lesson:%' then
    select count(*)::integer into v_event_count from public.learning_session_events
    where session_id=p_session_id and user_id=p_user_id and event_type='dialogue_quiz_answer';
    if v_event_count<1 then
      raise exception 'A server-recorded dialogue quiz answer is required' using errcode = '42501';
    end if;
    v_reward_type:='dialogue_lesson_completion';
    v_xp:=0;
  else
    select count(*)::integer into v_event_count from public.learning_session_events
    where session_id=p_session_id and user_id=p_user_id and event_type='dialogue_turn';
    if v_event_count<1 then
      raise exception 'A server-recorded dialogue turn is required' using errcode = '42501';
    end if;
    v_reward_type:='dialogue_completion';
    v_xp:=20;
  end if;

  select * into v_existing from public.reward_claims
  where user_id=p_user_id and reward_type=v_reward_type
    and reward_id=p_content_id and claim_period is null;
  if found then
    return pg_catalog.jsonb_build_object(
      'content_type',p_context_type,'content_id',p_content_id,
      'xp',0,'coins',0,'already_claimed',true
    );
  end if;

  v_reward:=public.apply_economy_reward(
    p_user_id,v_reward_type,p_content_id,null,v_xp,v_coins,'{}'::jsonb,
    p_operation_id,p_context_type,p_content_id,'v51_'||v_reward_type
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
