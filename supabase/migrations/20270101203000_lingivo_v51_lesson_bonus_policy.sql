-- Complete the deterministic and random v51 lesson-completion coin bonuses
-- on the trusted server: level-up, first activity, streak milestones, and luck.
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
  v_existing public.reward_claims%rowtype;
  v_already_claimed boolean := false;
  v_reward jsonb;
  v_total_xp_before integer := 0;
  v_level_bonus integer := 0;
  v_streak_bonus integer := 0;
  v_first_activity_bonus integer := 0;
  v_luck_bonus integer := 0;
  v_badge_bonus integer := 0;
  v_badge_ids text[] := array[]::text[];
  v_badge_id text;
  v_total_coins_before integer := 0;
  v_learned_count integer := 0;
  v_reviewed_words_count integer := 0;
  v_active_seconds integer := 0;
  v_streak integer := 0;
  v_local_date date;
  v_time_zone text := 'UTC';
  v_activity_count integer := 0;
  v_review_count_today integer := 0;
  v_first_activity_today boolean := false;
  v_roll integer;
  v_i integer;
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

  select * into v_existing from public.reward_claims
  where user_id=p_user_id and reward_type='lesson_completion'
    and reward_id=p_lesson_id and claim_period is null;
  v_already_claimed := found;

  v_score := pg_catalog.round((p_correct_count::numeric * 100) / p_question_count)::integer;
  v_stars := case when v_score>=100 then 3 when v_score>=80 then 2 else 1 end;
  v_base_xp := p_correct_count*10 + case when v_score=100 then 10 else 0 end + p_combo_bonus;

  select exists(
    select 1 from public.user_entitlements
    where user_id=p_user_id and entitlement_key='premium' and status='active'
      and valid_from<=pg_catalog.clock_timestamp()
      and (valid_until is null or valid_until>pg_catalog.clock_timestamp())
  ) into v_premium;
  v_xp := case when v_premium then pg_catalog.round(v_base_xp*1.5)::integer else v_base_xp end;

  if v_already_claimed then
    return pg_catalog.jsonb_build_object(
      'reward_type','lesson_completion','lesson_id',p_lesson_id,
      'score',v_score,'stars',v_stars,'xp',0,'coins',0,
      'premium_multiplier_applied',v_premium,'already_claimed',true
    );
  end if;

  select coalesce(sum(amount),0)::integer into v_total_xp_before
  from public.xp_ledger where user_id=p_user_id;
  if pg_catalog.floor(v_total_xp_before::numeric/200)
     < pg_catalog.floor((v_total_xp_before+v_xp)::numeric/200) then
    v_level_bonus := 20;
  end if;

  select coalesce(p.time_zone,'UTC') into v_time_zone
  from public.user_preferences p where p.user_id=p_user_id;
  v_time_zone := coalesce(v_time_zone,'UTC');
  v_local_date := (pg_catalog.clock_timestamp() at time zone v_time_zone)::date;

  select coalesce(s.current_streak,0) into v_streak
  from public.user_streak_state s where s.user_id=p_user_id;
  select coalesce(d.activity_count,0) into v_activity_count
  from public.user_activity_days d
  where d.user_id=p_user_id and d.local_date=v_local_date;
  select count(*)::integer into v_review_count_today
  from public.vocabulary_review_events e
  where e.user_id=p_user_id
    and e.created_at >= (v_local_date::timestamp at time zone v_time_zone)
    and e.created_at < ((v_local_date+1)::timestamp at time zone v_time_zone);

  v_first_activity_today := v_activity_count=1 and v_review_count_today=0;
  if v_first_activity_today then
    v_first_activity_bonus := 3;
    if v_streak in (3,7,14,30,60,100) then
      v_streak_bonus := v_streak*3+10;
    end if;
  end if;

  for v_i in 1..p_correct_count loop
    if pg_catalog.random()<0.12 then
      v_luck_bonus := v_luck_bonus + 1 + pg_catalog.floor(pg_catalog.random()*3)::integer;
    end if;
  end loop;

  select coalesce(sum(amount),0)::integer into v_total_coins_before
  from public.coin_ledger where user_id=p_user_id;
  select count(distinct word_id)::integer into v_learned_count
  from public.vocabulary_learning_state
  where user_id=p_user_id and status in ('learning','known','mastered');
  select count(distinct word_id)::integer into v_reviewed_words_count
  from public.vocabulary_review_state where user_id=p_user_id;
  select coalesce(sum(active_seconds),0)::integer into v_active_seconds
  from public.user_activity_days where user_id=p_user_id;

  if v_total_xp_before+v_xp>=100 and not exists(
    select 1 from public.user_achievements where user_id=p_user_id and achievement_id='xp100' and achievement_revision='v51'
  ) then v_badge_ids:=pg_catalog.array_append(v_badge_ids,'xp100'); end if;
  if v_total_xp_before+v_xp>=500 and not exists(
    select 1 from public.user_achievements where user_id=p_user_id and achievement_id='xp500' and achievement_revision='v51'
  ) then v_badge_ids:=pg_catalog.array_append(v_badge_ids,'xp500'); end if;
  if v_total_xp_before+v_xp>=1000 and not exists(
    select 1 from public.user_achievements where user_id=p_user_id and achievement_id='xp1000' and achievement_revision='v51'
  ) then v_badge_ids:=pg_catalog.array_append(v_badge_ids,'xp1000'); end if;
  if v_streak>=3 and not exists(
    select 1 from public.user_achievements where user_id=p_user_id and achievement_id='st3' and achievement_revision='v51'
  ) then v_badge_ids:=pg_catalog.array_append(v_badge_ids,'st3'); end if;
  if v_streak>=7 and not exists(
    select 1 from public.user_achievements where user_id=p_user_id and achievement_id='st7' and achievement_revision='v51'
  ) then v_badge_ids:=pg_catalog.array_append(v_badge_ids,'st7'); end if;
  if v_streak>=30 and not exists(
    select 1 from public.user_achievements where user_id=p_user_id and achievement_id='st30' and achievement_revision='v51'
  ) then v_badge_ids:=pg_catalog.array_append(v_badge_ids,'st30'); end if;
  if v_learned_count>=10 and not exists(
    select 1 from public.user_achievements where user_id=p_user_id and achievement_id='lw10' and achievement_revision='v51'
  ) then v_badge_ids:=pg_catalog.array_append(v_badge_ids,'lw10'); end if;
  if v_learned_count>=25 and not exists(
    select 1 from public.user_achievements where user_id=p_user_id and achievement_id='lw25' and achievement_revision='v51'
  ) then v_badge_ids:=pg_catalog.array_append(v_badge_ids,'lw25'); end if;
  if v_total_coins_before>=100 and not exists(
    select 1 from public.user_achievements where user_id=p_user_id and achievement_id='c100' and achievement_revision='v51'
  ) then v_badge_ids:=pg_catalog.array_append(v_badge_ids,'c100'); end if;
  if v_reviewed_words_count>=10 and not exists(
    select 1 from public.user_achievements where user_id=p_user_id and achievement_id='cd10' and achievement_revision='v51'
  ) then v_badge_ids:=pg_catalog.array_append(v_badge_ids,'cd10'); end if;
  if v_active_seconds>=3600 and not exists(
    select 1 from public.user_achievements where user_id=p_user_id and achievement_id='tm60' and achievement_revision='v51'
  ) then v_badge_ids:=pg_catalog.array_append(v_badge_ids,'tm60'); end if;

  v_badge_bonus := pg_catalog.cardinality(v_badge_ids)*10;
  foreach v_badge_id in array v_badge_ids loop
    insert into public.user_achievements(user_id,achievement_id,achievement_revision,metadata)
    values(p_user_id,v_badge_id,'v51',pg_catalog.jsonb_build_object('source','lesson_completion','lesson_id',p_lesson_id))
    on conflict(user_id,achievement_id,achievement_revision) do nothing;
  end loop;

  v_coins := 5 + v_stars*2
    + case when p_best_combo>=5 then 3 else 0 end
    + v_level_bonus + v_first_activity_bonus + v_streak_bonus + v_luck_bonus + v_badge_bonus;

  v_reward := public.apply_economy_reward(
    p_user_id,'lesson_completion',p_lesson_id,null,v_xp,v_coins,'{}'::jsonb,
    p_operation_id,'lesson',p_lesson_id,'v51_lesson_completion'
  );

  return pg_catalog.jsonb_build_object(
    'reward_type','lesson_completion','lesson_id',p_lesson_id,
    'score',v_score,'stars',v_stars,'xp',v_xp,'base_xp',v_base_xp,
    'coins',v_coins,'bonus_coins',pg_catalog.jsonb_build_object(
      'level_up',v_level_bonus,'first_activity',v_first_activity_bonus,
      'streak_milestone',v_streak_bonus,'luck',v_luck_bonus,'achievements',v_badge_bonus
    ),
    'new_achievements',pg_catalog.to_jsonb(v_badge_ids),
    'premium_multiplier_applied',v_premium,
    'already_claimed',false,'ledger_result',v_reward
  );
end;
$lingivo_lesson_reward$;
revoke all on function public.grant_v51_lesson_completion_reward(uuid,text,integer,integer,integer,integer,uuid)
  from public,anon,authenticated;
grant execute on function public.grant_v51_lesson_completion_reward(uuid,text,integer,integer,integer,integer,uuid)
  to service_role;
