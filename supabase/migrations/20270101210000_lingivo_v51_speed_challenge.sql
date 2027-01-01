-- Trusted v51 timed vocabulary challenge attempts.
-- Questions and answer keys are generated and scored by the Edge Function; the
-- browser can read neither the stored answer key nor write attempt rows.
create table public.v51_training_challenge_attempts (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  operation_id uuid not null,
  challenge_type text not null check (challenge_type = 'speed'),
  question_set jsonb not null check (jsonb_typeof(question_set) = 'array' and jsonb_array_length(question_set) = 10),
  status text not null default 'active' check (status in ('active','completed','expired')),
  started_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  completed_at timestamptz,
  score integer check (score is null or score between 0 and 200),
  result jsonb check (result is null or jsonb_typeof(result) = 'object'),
  unique (user_id, operation_id)
);
create index v51_training_challenge_user_started_idx
  on public.v51_training_challenge_attempts(user_id, started_at desc);
alter table public.v51_training_challenge_attempts enable row level security;
revoke all on table public.v51_training_challenge_attempts from anon, authenticated;
grant all on table public.v51_training_challenge_attempts to service_role;

create or replace function public.record_v51_speed_challenge_result(
  p_user_id uuid,
  p_challenge_id uuid,
  p_score integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_speed_reward$
declare
  v_attempt public.v51_training_challenge_attempts%rowtype;
  v_previous_best integer := 0;
  v_new_record boolean := false;
  v_new_achievement boolean := false;
  v_coins integer := 0;
  v_reward jsonb;
  v_result jsonb;
begin
  if p_user_id is null or p_challenge_id is null
    or p_score is null or p_score < 0 or p_score > 200 then
    raise exception 'Invalid speed challenge result' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':v51-speed-challenge:' || p_challenge_id::text, 0)
  );

  select * into v_attempt
  from public.v51_training_challenge_attempts
  where id = p_challenge_id and user_id = p_user_id
  for update;

  if not found then
    raise exception 'Speed challenge was not found for this learner' using errcode = '42501';
  end if;

  if v_attempt.status = 'completed' then
    return coalesce(v_attempt.result, '{}'::jsonb) || pg_catalog.jsonb_build_object('already_completed', true);
  end if;

  if v_attempt.status <> 'active'
    or pg_catalog.clock_timestamp() > v_attempt.expires_at + interval '15 seconds' then
    update public.v51_training_challenge_attempts set status='expired'
    where id=p_challenge_id and user_id=p_user_id;
    raise exception 'The speed challenge has expired' using errcode = '22023';
  end if;

  select coalesce(max(score),0)::integer into v_previous_best
  from public.v51_training_challenge_attempts
  where user_id=p_user_id and challenge_type='speed' and status='completed';
  v_new_record := p_score > v_previous_best;
  v_coins := pg_catalog.floor(p_score::numeric / 20)::integer
    + case when v_new_record then 5 else 0 end;

  if p_score >= 10 then
    insert into public.user_achievements(user_id,achievement_id,achievement_revision,metadata)
    values(p_user_id,'sp10','v51',pg_catalog.jsonb_build_object(
      'source','verified_speed_challenge','challenge_id',p_challenge_id,'score',p_score
    ))
    on conflict(user_id,achievement_id,achievement_revision) do nothing;
    v_new_achievement := found;
    if v_new_achievement then v_coins := v_coins + 10; end if;
  end if;

  if p_score = 0 then
    v_result := pg_catalog.jsonb_build_object(
      'challenge_id',p_challenge_id,'score',0,'xp',0,'coins',0,
      'previous_best',v_previous_best,'best_score',v_previous_best,
      'new_record',false,'achievement_unlocked',false,
      'already_completed',false
    );
    update public.v51_training_challenge_attempts
    set status='completed', completed_at=pg_catalog.clock_timestamp(),
        score=0, result=v_result
    where id=p_challenge_id and user_id=p_user_id;
    return v_result;
  end if;

  v_reward := public.apply_economy_reward(
    p_user_id,
    'speed_challenge',
    p_challenge_id::text,
    null,
    p_score,
    v_coins,
    '{}'::jsonb,
    v_attempt.operation_id,
    'training_challenge',
    'speed',
    'v51_speed_challenge'
  );

  v_result := pg_catalog.jsonb_build_object(
    'challenge_id',p_challenge_id,
    'score',p_score,
    'xp',p_score,
    'coins',v_coins,
    'previous_best',v_previous_best,
    'best_score',greatest(v_previous_best,p_score),
    'new_record',v_new_record,
    'achievement_unlocked',v_new_achievement,
    'already_completed',false,
    'ledger_result',v_reward
  );

  update public.v51_training_challenge_attempts
  set status='completed', completed_at=pg_catalog.clock_timestamp(),
      score=p_score, result=v_result
  where id=p_challenge_id and user_id=p_user_id;

  return v_result;
end;
$lingivo_speed_reward$;

revoke all on function public.record_v51_speed_challenge_result(uuid,uuid,integer)
  from public, anon, authenticated;
grant execute on function public.record_v51_speed_challenge_result(uuid,uuid,integer)
  to service_role;
