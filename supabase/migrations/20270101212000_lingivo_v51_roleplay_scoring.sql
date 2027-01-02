-- Store only server-derived roleplay scoring evidence; raw learner text is never persisted.
create table public.roleplay_turn_evidence (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.learning_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  dialogue_id text not null check (length(btrim(dialogue_id)) between 1 and 200),
  turn_index integer not null check (turn_index between 0 and 100),
  word_count integer not null check (word_count between 1 and 200),
  matched boolean not null,
  used_hint boolean not null,
  created_at timestamptz not null default clock_timestamp(),
  unique(user_id,dialogue_id,turn_index)
);
create index roleplay_turn_evidence_user_created_idx
  on public.roleplay_turn_evidence(user_id,created_at desc);
alter table public.roleplay_turn_evidence enable row level security;
revoke all on table public.roleplay_turn_evidence from anon,authenticated;
grant select on table public.roleplay_turn_evidence to authenticated;
grant all on table public.roleplay_turn_evidence to service_role;
create policy roleplay_turn_evidence_select_own on public.roleplay_turn_evidence
  for select to authenticated using ((select auth.uid())=user_id);

create table public.roleplay_turn_hints (
  session_id uuid not null references public.learning_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  dialogue_id text not null,
  turn_index integer not null check (turn_index between 0 and 100),
  requested_at timestamptz not null default clock_timestamp(),
  primary key(user_id,dialogue_id,turn_index)
);
alter table public.roleplay_turn_hints enable row level security;
revoke all on table public.roleplay_turn_hints from anon,authenticated;
grant select on table public.roleplay_turn_hints to authenticated;
grant all on table public.roleplay_turn_hints to service_role;
create policy roleplay_turn_hints_select_own on public.roleplay_turn_hints
  for select to authenticated using ((select auth.uid())=user_id);

create table public.user_daily_roleplay_bonus_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date date not null,
  time_zone text not null check (length(time_zone) between 1 and 100),
  claimed_at timestamptz not null default clock_timestamp(),
  primary key(user_id,local_date)
);
alter table public.user_daily_roleplay_bonus_claims enable row level security;
revoke all on table public.user_daily_roleplay_bonus_claims from anon,authenticated;
grant select on table public.user_daily_roleplay_bonus_claims to authenticated;
grant all on table public.user_daily_roleplay_bonus_claims to service_role;
create policy user_daily_roleplay_bonus_claims_select_own on public.user_daily_roleplay_bonus_claims
  for select to authenticated using ((select auth.uid())=user_id);

create or replace function public.record_v51_roleplay_hint(
  p_user_id uuid,
  p_session_id uuid,
  p_dialogue_id text,
  p_turn_index integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_roleplay_hint$
declare
  v_session public.learning_sessions%rowtype;
  v_inserted uuid;
begin
  if p_user_id is null or p_session_id is null
    or p_dialogue_id is null or pg_catalog.length(pg_catalog.btrim(p_dialogue_id)) not between 1 and 200
    or p_turn_index is null or p_turn_index not between 0 and 100 then
    raise exception 'Invalid roleplay hint request' using errcode = '22023';
  end if;
  select * into v_session from public.learning_sessions
  where id=p_session_id and user_id=p_user_id for update;
  if not found or v_session.status<>'active'
    or v_session.context_type<>'dialogue' or v_session.context_id<>p_dialogue_id then
    raise exception 'An active owned roleplay session is required' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':roleplay:' || p_dialogue_id,0)
  );
  if exists(select 1 from public.reward_claims
    where user_id=p_user_id and reward_type='dialogue_completion'
      and reward_id=p_dialogue_id and claim_period is null) then
    return pg_catalog.jsonb_build_object(
      'turn_index',p_turn_index,'hint_recorded',true,'already_recorded',true
    );
  end if;
  if exists(select 1 from public.roleplay_turn_evidence
    where user_id=p_user_id and dialogue_id=p_dialogue_id and turn_index=p_turn_index) then
    raise exception 'Roleplay hint cannot be recorded after the turn was submitted' using errcode = '22023';
  end if;
  insert into public.roleplay_turn_hints(session_id,user_id,dialogue_id,turn_index)
  values(p_session_id,p_user_id,p_dialogue_id,p_turn_index)
  on conflict(user_id,dialogue_id,turn_index) do nothing
  returning session_id into v_inserted;
  return pg_catalog.jsonb_build_object(
    'turn_index',p_turn_index,'hint_recorded',true,'already_recorded',v_inserted is null
  );
end;
$lingivo_roleplay_hint$;
revoke all on function public.record_v51_roleplay_hint(uuid,uuid,text,integer)
  from public,anon,authenticated;
grant execute on function public.record_v51_roleplay_hint(uuid,uuid,text,integer)
  to service_role;

create or replace function public.record_v51_roleplay_turn_evidence(
  p_user_id uuid,
  p_session_id uuid,
  p_dialogue_id text,
  p_turn_index integer,
  p_word_count integer,
  p_matched boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_roleplay_turn$
declare
  v_session public.learning_sessions%rowtype;
  v_existing public.roleplay_turn_evidence%rowtype;
  v_recorded_count integer := 0;
  v_evidence_id uuid;
  v_used_hint boolean := false;
begin
  if p_user_id is null or p_session_id is null
    or p_dialogue_id is null or pg_catalog.length(pg_catalog.btrim(p_dialogue_id)) not between 1 and 200
    or p_turn_index is null or p_turn_index not between 0 and 100
    or p_word_count is null or p_word_count not between 1 and 200
    or p_matched is null then
    raise exception 'Invalid roleplay turn evidence' using errcode = '22023';
  end if;

  select * into v_session from public.learning_sessions
  where id=p_session_id and user_id=p_user_id for update;
  if not found or v_session.status<>'active'
    or v_session.context_type<>'dialogue' or v_session.context_id<>p_dialogue_id then
    raise exception 'An active owned roleplay session is required' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':roleplay:' || p_dialogue_id,0)
  );
  select exists(select 1 from public.roleplay_turn_hints
    where user_id=p_user_id and dialogue_id=p_dialogue_id and turn_index=p_turn_index
  ) into v_used_hint;

  select * into v_existing from public.roleplay_turn_evidence
  where user_id=p_user_id and dialogue_id=p_dialogue_id and turn_index=p_turn_index;
  if found then
    if exists(select 1 from public.reward_claims
      where user_id=p_user_id and reward_type='dialogue_completion'
        and reward_id=p_dialogue_id and claim_period is null) then
      return pg_catalog.jsonb_build_object(
        'evidence_id',v_existing.id,'turn_index',p_turn_index,'already_recorded',true
      );
    end if;
    if v_existing.user_id<>p_user_id or v_existing.dialogue_id<>p_dialogue_id
      or v_existing.word_count<>p_word_count or v_existing.matched<>p_matched
      or v_existing.used_hint<>v_used_hint then
      raise exception 'Roleplay turn index was already recorded with different evidence' using errcode = '22023';
    end if;
    return pg_catalog.jsonb_build_object(
      'evidence_id',v_existing.id,'turn_index',p_turn_index,'already_recorded',true
    );
  end if;

  select count(*)::integer into v_recorded_count
  from public.roleplay_turn_evidence
  where user_id=p_user_id and dialogue_id=p_dialogue_id;
  if p_turn_index<>v_recorded_count then
    raise exception 'Roleplay turns must be recorded sequentially' using errcode = '22023';
  end if;

  insert into public.roleplay_turn_evidence(
    session_id,user_id,dialogue_id,turn_index,word_count,matched,used_hint
  ) values (
    p_session_id,p_user_id,p_dialogue_id,p_turn_index,p_word_count,p_matched,v_used_hint
  ) returning id into v_evidence_id;

  insert into public.learning_session_events(
    session_id,user_id,event_type,event_key,event_index
  ) values (
    p_session_id,p_user_id,'dialogue_turn','turn-'||p_turn_index::text,p_turn_index
  ) on conflict(session_id,event_type,event_key) do nothing;

  return pg_catalog.jsonb_build_object(
    'evidence_id',v_evidence_id,'turn_index',p_turn_index,'already_recorded',false
  );
end;
$lingivo_roleplay_turn$;
revoke all on function public.record_v51_roleplay_turn_evidence(uuid,uuid,text,integer,integer,boolean)
  from public,anon,authenticated;
grant execute on function public.record_v51_roleplay_turn_evidence(uuid,uuid,text,integer,integer,boolean)
  to service_role;

drop function public.grant_v51_content_completion_reward(uuid,text,text,uuid,uuid);
create function public.grant_v51_content_completion_reward(
  p_user_id uuid,
  p_context_type text,
  p_content_id text,
  p_session_id uuid,
  p_operation_id uuid,
  p_expected_turn_count integer default 0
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
  v_xp integer := 0;
  v_coins integer := 5;
  v_event_count integer := 0;
  v_turn_count integer := 0;
  v_turn_xp integer := 0;
  v_trust integer := 0;
  v_stars integer := 1;
  v_progress_bonus integer := 0;
  v_daily_bonus integer := 0;
  v_time_zone text := 'UTC';
  v_local_date date;
  v_daily_claimed uuid;
begin
  if p_user_id is null or p_session_id is null or p_operation_id is null
    or p_context_type is null or p_content_id is null
    or p_context_type not in ('story','dialogue')
    or nullif(pg_catalog.btrim(p_content_id),'') is null
    or pg_catalog.length(p_content_id)>200
    or p_expected_turn_count is null or p_expected_turn_count not between 0 and 100 then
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
    if p_expected_turn_count<>0 then
      raise exception 'Story completion does not accept roleplay turn counts' using errcode = '22023';
    end if;
    select count(*)::integer into v_event_count from public.learning_session_events
    where session_id=p_session_id and user_id=p_user_id and event_type='story_page';
    if v_event_count<1 then
      raise exception 'At least one server-recorded story page is required' using errcode = '42501';
    end if;
    v_reward_type:='story_completion';
    v_xp:=15;
    v_coins:=5;
  elsif p_content_id like 'lesson:%' then
    if p_expected_turn_count<>0 then
      raise exception 'Regular dialogue completion does not accept roleplay turn counts' using errcode = '22023';
    end if;
    select count(*)::integer into v_event_count from public.learning_session_events
    where session_id=p_session_id and user_id=p_user_id and event_type='dialogue_quiz_answer';
    if v_event_count<1 then
      raise exception 'A server-recorded dialogue quiz answer is required' using errcode = '42501';
    end if;
    v_reward_type:='dialogue_lesson_completion';
    v_xp:=0;
    v_coins:=5;
  else
    if p_expected_turn_count<1 then
      raise exception 'A server-defined roleplay turn count is required' using errcode = '22023';
    end if;
    select count(*)::integer,
      coalesce(sum(case when used_hint then 4 when word_count>=3 then 8 else 3 end),0)::integer,
      least(100,coalesce(sum(
        (case when matched then 18 else 6 end)
        + (case when word_count>=4 then 6 else 0 end)
        - (case when used_hint then 3 else 0 end)
      ),0))::integer
    into v_turn_count,v_turn_xp,v_trust
    from public.roleplay_turn_evidence
    where user_id=p_user_id and dialogue_id=p_content_id;

    if v_turn_count<>p_expected_turn_count then
      raise exception 'Every server-defined roleplay turn must have verified evidence' using errcode = '42501';
    end if;

    v_stars:=1 + case when v_trust>=40 then 1 else 0 end
      + case when v_trust>=75 then 1 else 0 end;
    v_progress_bonus:=case when pg_catalog.left(p_content_id,2)='L_' then 10 else 0 end;
    v_xp:=20+v_turn_xp+v_progress_bonus;
    v_coins:=v_stars*3+5;
    v_reward_type:='dialogue_completion';

    select * into v_existing from public.reward_claims
    where user_id=p_user_id and reward_type=v_reward_type
      and reward_id=p_content_id and claim_period is null;
    if found then
      return pg_catalog.jsonb_build_object(
        'content_type',p_context_type,'content_id',p_content_id,
        'xp',0,'coins',0,'stars',v_stars,'trust',v_trust,
        'already_claimed',true
      );
    end if;

    if pg_catalog.left(p_content_id,2)='L_' then
      select coalesce(p.time_zone,'UTC') into v_time_zone
      from public.user_preferences p where p.user_id=p_user_id;
      v_time_zone:=coalesce(v_time_zone,'UTC');
      if not exists(select 1 from pg_catalog.pg_timezone_names where name=v_time_zone) then v_time_zone:='UTC'; end if;
      v_local_date:=(pg_catalog.clock_timestamp() at time zone v_time_zone)::date;
      insert into public.user_daily_roleplay_bonus_claims(user_id,local_date,time_zone)
      values(p_user_id,v_local_date,v_time_zone)
      on conflict(user_id,local_date) do nothing
      returning user_id into v_daily_claimed;
      if v_daily_claimed is not null then
        v_daily_bonus:=10;
        v_coins:=v_coins+v_daily_bonus;
      end if;
    end if;
    v_reward_type:='dialogue_completion';
  end if;

  select * into v_existing from public.reward_claims
  where user_id=p_user_id and reward_type=v_reward_type
    and reward_id=p_content_id and claim_period is null;
  if found then
    return pg_catalog.jsonb_build_object(
      'content_type',p_context_type,'content_id',p_content_id,
      'xp',0,'coins',0,'stars',v_stars,'trust',v_trust,
      'already_claimed',true
    );
  end if;

  v_reward:=public.apply_economy_reward(
    p_user_id,v_reward_type,p_content_id,null,v_xp,v_coins,'{}'::jsonb,
    p_operation_id,p_context_type,p_content_id,'v51_'||v_reward_type
  );

  return pg_catalog.jsonb_build_object(
    'content_type',p_context_type,'content_id',p_content_id,
    'xp',v_xp,'coins',v_coins,'stars',v_stars,'trust',v_trust,
    'turn_xp',v_turn_xp,'progress_bonus',v_progress_bonus,
    'daily_bonus',v_daily_bonus,'already_claimed',false,
    'ledger_result',v_reward
  );
end;
$lingivo_content_reward$;
revoke all on function public.grant_v51_content_completion_reward(uuid,text,text,uuid,uuid,integer)
  from public,anon,authenticated;
grant execute on function public.grant_v51_content_completion_reward(uuid,text,text,uuid,uuid,integer)
  to service_role;
