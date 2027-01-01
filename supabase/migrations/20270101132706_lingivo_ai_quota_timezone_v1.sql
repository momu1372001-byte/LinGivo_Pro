-- Preserve the existing RPC contract while using each learner's local calendar day.
create or replace function public.consume_ai_request(
  p_user_id uuid,
  p_daily_limit integer default 30
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_time_zone text;
  v_local_date date;
  v_day_start timestamptz;
  v_next_day_start timestamptz;
  v_request_count integer;
begin
  if p_user_id is null or p_daily_limit is null or p_daily_limit < 1 then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  select coalesce(nullif(btrim(time_zone), ''), 'UTC')
    into v_time_zone
  from public.user_preferences
  where user_id = p_user_id;

  if not found then
    v_time_zone := 'UTC';
  end if;

  -- Convert each local midnight independently; this handles 23/25-hour DST days.
  begin
    v_local_date := (now() at time zone v_time_zone)::date;
    v_day_start := v_local_date::timestamp at time zone v_time_zone;
    v_next_day_start := (v_local_date + 1)::timestamp at time zone v_time_zone;
  exception
    when invalid_parameter_value then
      v_time_zone := 'UTC';
      v_local_date := (now() at time zone 'UTC')::date;
      v_day_start := v_local_date::timestamp at time zone 'UTC';
      v_next_day_start := (v_local_date + 1)::timestamp at time zone 'UTC';
  end;

  select count(*)::integer
    into v_request_count
  from public.ai_usage_events
  where user_id = p_user_id
    and created_at >= v_day_start
    and created_at < v_next_day_start;

  if v_request_count >= p_daily_limit then
    return false;
  end if;

  insert into public.ai_usage_events (user_id) values (p_user_id);
  return true;
end;
$$;

revoke all on function public.consume_ai_request(uuid, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_request(uuid, integer) to service_role;
comment on function public.consume_ai_request(uuid, integer)
  is 'Atomically consumes one AI request within the learner local calendar day; falls back to UTC for missing or invalid IANA time zones.';

-- Persist the v51 short learning steps as well as its spaced intervals.
alter table public.vocabulary_review_state
  add column if not exists learning_step smallint not null default 0 check (learning_step between 0 and 1),
  add column if not exists learning_step_minutes smallint not null default 1 check (learning_step_minutes in (1, 10)),
  add column if not exists previous_interval_days numeric(8,3) not null default 0 check (previous_interval_days >= 0),
  add column if not exists lapse_count integer not null default 0 check (lapse_count >= 0),
  add column if not exists learning_active boolean not null default false;

alter table public.vocabulary_review_state
  alter column ease_factor type numeric(8,3);
alter table public.vocabulary_review_state
  drop constraint if exists vocabulary_review_state_ease_factor_check;
alter table public.vocabulary_review_state
  add constraint vocabulary_review_state_ease_factor_check
  check (ease_factor is null or ease_factor >= 1.0);

-- All schedule writes go through the validated, idempotent RPC below.
revoke insert on table public.vocabulary_review_events from authenticated;
drop policy if exists vocabulary_review_events_insert_own on public.vocabulary_review_events;
revoke insert, update on table public.vocabulary_review_state from authenticated;
drop policy if exists vocabulary_review_state_insert_own on public.vocabulary_review_state;
drop policy if exists vocabulary_review_state_update_own on public.vocabulary_review_state;

create or replace function public.apply_vocabulary_review(
  p_word_id text,
  p_content_revision text,
  p_grade smallint,
  p_client_operation_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_srs$
declare
  v_user_id uuid := auth.uid();
  v_event_id uuid;
  v_existing public.vocabulary_review_events%rowtype;
  v_state public.vocabulary_review_state%rowtype;
  v_has_state boolean := false;
  v_now timestamptz;
  v_interval numeric(8,3);
  v_previous numeric(8,3);
  v_ease numeric(8,3);
  v_step smallint;
  v_minutes smallint;
  v_repetitions integer;
  v_lapses integer;
  v_learning_active boolean;
  v_due timestamptz;
  v_algorithm constant text := 'v51-sm2-steps-v1';
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_word_id is null or length(btrim(p_word_id)) = 0
    or p_content_revision is null or length(btrim(p_content_revision)) = 0
    or p_client_operation_id is null
    or p_grade is null or p_grade < 0 or p_grade > 3 then
    raise exception 'Invalid vocabulary review input' using errcode = '22023';
  end if;

  -- Serialize reviews for the same learner/word/revision, including first-review races.
  perform pg_advisory_xact_lock(hashtextextended(
    v_user_id::text || ':' || p_word_id || ':' || p_content_revision, 0
  ));
  v_now := clock_timestamp();

  insert into public.vocabulary_review_events(
    user_id, word_id, content_revision, grade, reviewed_at, algorithm_version, client_operation_id
  ) values (
    v_user_id, p_word_id, p_content_revision, p_grade, v_now, v_algorithm, p_client_operation_id
  )
  on conflict (user_id, client_operation_id) do nothing
  returning id into v_event_id;

  if v_event_id is null then
    select * into v_existing
    from public.vocabulary_review_events
    where user_id = v_user_id and client_operation_id = p_client_operation_id;
    if not found or v_existing.word_id <> p_word_id
      or v_existing.content_revision <> p_content_revision or v_existing.grade <> p_grade then
      raise exception 'Idempotency key was already used for a different review' using errcode = '22023';
    end if;
    select * into v_state
    from public.vocabulary_review_state
    where user_id = v_user_id and word_id = p_word_id and content_revision = p_content_revision;
    if not found then
      raise exception 'Review event exists without its review state' using errcode = '23514';
    end if;
    return to_jsonb(v_state) || jsonb_build_object('already_applied', true);
  end if;

  select * into v_state
  from public.vocabulary_review_state
  where user_id = v_user_id and word_id = p_word_id and content_revision = p_content_revision
  for update;
  v_has_state := found;

  if not v_has_state then
    v_interval := 0;
    v_previous := 0;
    v_ease := 2.5;
    v_step := 0;
    v_minutes := 1;
    v_repetitions := 0;
    v_lapses := 0;
    v_learning_active := true;
    v_due := v_now + interval '1 minute';
    if p_grade = 0 then
      v_step := 0;
      v_minutes := 1;
    elsif p_grade = 1 then
      v_step := 0;
      v_minutes := 1;
    elsif p_grade = 2 then
      v_step := 1;
      v_minutes := 10;
    else
      v_interval := 4;
      v_repetitions := 1;
      v_learning_active := false;
      v_step := 0;
      v_minutes := 1;
      v_due := v_now + interval '4 days';
    end if;
  else
    v_interval := v_state.interval_days;
    v_previous := v_state.previous_interval_days;
    v_ease := coalesce(v_state.ease_factor, 2.5);
    v_step := v_state.learning_step;
    v_minutes := v_state.learning_step_minutes;
    v_repetitions := v_state.repetitions;
    v_lapses := v_state.lapse_count;
    v_learning_active := v_state.learning_active;

    if v_learning_active then
      if p_grade = 0 then
        v_step := 0; v_minutes := 1; v_due := v_now + interval '1 minute';
      elsif p_grade = 1 then
        v_minutes := case when v_step = 0 then 1 else 10 end;
        v_due := v_now + make_interval(mins => v_minutes);
      elsif p_grade = 2 and v_step = 0 then
        v_step := 1; v_minutes := 10; v_due := v_now + interval '10 minutes';
      else
        v_interval := greatest(case when v_previous > 0 then 2 else 4 end,
          round(v_previous * case when p_grade = 3 then 0.6 else 0.4 end));
        v_repetitions := v_repetitions + 1;
        v_learning_active := false;
        v_step := 0; v_minutes := 1;
        v_due := v_now + (v_interval * interval '1 day');
      end if;
    elsif p_grade = 0 then
      v_lapses := v_lapses + 1;
      v_ease := greatest(1.3, v_ease - 0.2);
      v_previous := v_interval;
      v_learning_active := true;
      v_step := 0; v_minutes := 1; v_due := v_now + interval '1 minute';
    elsif p_grade = 1 then
      v_ease := greatest(1.3, v_ease - 0.15);
      v_interval := greatest(v_interval + 1, round(v_interval * 1.2));
      v_repetitions := v_repetitions + 1;
      v_learning_active := false;
      v_due := v_now + (v_interval * interval '1 day');
    elsif p_grade = 2 then
      v_interval := greatest(v_interval + 1, round(v_interval * v_ease));
      v_repetitions := v_repetitions + 1;
      v_learning_active := false;
      v_due := v_now + (v_interval * interval '1 day');
    else
      v_ease := v_ease + 0.15;
      v_interval := greatest(v_interval + 2, round(v_interval * v_ease * 1.3));
      v_repetitions := v_repetitions + 1;
      v_learning_active := false;
      v_due := v_now + (v_interval * interval '1 day');
    end if;
  end if;

  insert into public.vocabulary_review_state(
    user_id, word_id, content_revision, algorithm_version, repetitions, interval_days,
    ease_factor, next_review_at, last_reviewed_at, learning_step, learning_step_minutes,
    previous_interval_days, lapse_count, learning_active, updated_at
  ) values (
    v_user_id, p_word_id, p_content_revision, v_algorithm, v_repetitions, v_interval,
    v_ease, v_due, v_now, v_step, v_minutes, v_previous, v_lapses, v_learning_active, v_now
  )
  on conflict (user_id, word_id, content_revision) do update set
    algorithm_version = excluded.algorithm_version,
    repetitions = excluded.repetitions,
    interval_days = excluded.interval_days,
    ease_factor = excluded.ease_factor,
    next_review_at = excluded.next_review_at,
    last_reviewed_at = excluded.last_reviewed_at,
    learning_step = excluded.learning_step,
    learning_step_minutes = excluded.learning_step_minutes,
    previous_interval_days = excluded.previous_interval_days,
    lapse_count = excluded.lapse_count,
    learning_active = excluded.learning_active,
    updated_at = excluded.updated_at
  returning * into v_state;

  return to_jsonb(v_state) || jsonb_build_object('already_applied', false);
end;
$lingivo_srs$;

revoke all on function public.apply_vocabulary_review(text, text, smallint, uuid) from public, anon;
grant execute on function public.apply_vocabulary_review(text, text, smallint, uuid) to authenticated;
comment on function public.apply_vocabulary_review(text, text, smallint, uuid)
  is 'Applies the exact Lingivo v51 1/10-minute learning steps and SM-2-like interval schedule atomically with an idempotent review event; caller identity is auth.uid().';
