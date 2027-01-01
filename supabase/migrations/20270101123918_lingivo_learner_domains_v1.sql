-- Additive learner-domain persistence. Existing tables and their keys remain unchanged.
-- All user-owned rows are scoped to auth.users and protected by RLS.

alter table public.user_preferences
  add column if not exists time_zone text not null default 'UTC',
  add column if not exists ui_locale text not null default 'ar';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'user_preferences_time_zone_nonempty'
      and conrelid = 'public.user_preferences'::regclass
  ) then
    alter table public.user_preferences
      add constraint user_preferences_time_zone_nonempty check (length(time_zone) between 1 and 100);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'user_preferences_ui_locale_check'
      and conrelid = 'public.user_preferences'::regclass
  ) then
    alter table public.user_preferences
      add constraint user_preferences_ui_locale_check check (ui_locale in ('ar','en','fr','es','tr'));
  end if;
end
$$;

create table public.lesson_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null,
  content_revision text not null,
  attempt_no integer not null check (attempt_no > 0),
  score numeric(5,2) not null check (score between 0 and 100),
  correct_count integer not null default 0 check (correct_count >= 0),
  question_count integer not null default 0 check (question_count >= 0 and correct_count <= question_count),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  started_at timestamptz not null,
  finished_at timestamptz not null,
  client_operation_id uuid not null,
  created_at timestamptz not null default now(),
  check (finished_at >= started_at),
  unique (user_id, client_operation_id)
);
create index lesson_attempts_user_lesson_finished_idx
  on public.lesson_attempts (user_id, lesson_id, finished_at desc);

create table public.lesson_node_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  node_id text not null,
  content_revision text not null,
  status text not null check (status in ('locked','available','in_progress','completed')),
  best_score numeric(5,2) check (best_score is null or best_score between 0 and 100),
  stars smallint not null default 0 check (stars between 0 and 3),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, node_id, content_revision)
);
create index lesson_node_progress_user_status_idx on public.lesson_node_progress (user_id, status);

create table public.vocabulary_learning_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  word_id text not null,
  content_revision text not null,
  status text not null check (status in ('new','learning','known','mastered')),
  first_seen_at timestamptz,
  last_seen_at timestamptz,
  correct_count integer not null default 0 check (correct_count >= 0),
  incorrect_count integer not null default 0 check (incorrect_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, word_id, content_revision)
);
create index vocabulary_learning_state_user_status_idx
  on public.vocabulary_learning_state (user_id, status, last_seen_at desc);

create table public.vocabulary_review_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  word_id text not null,
  content_revision text not null,
  algorithm_version text not null,
  repetitions integer not null default 0 check (repetitions >= 0),
  interval_days numeric(8,3) not null default 0 check (interval_days >= 0),
  ease_factor numeric(5,3) check (ease_factor is null or ease_factor between 1.0 and 5.0),
  next_review_at timestamptz not null,
  last_reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, word_id, content_revision)
);
create index vocabulary_review_state_due_idx
  on public.vocabulary_review_state (user_id, next_review_at);

create table public.vocabulary_review_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  word_id text not null,
  content_revision text not null,
  grade smallint not null check (grade between 0 and 5),
  reviewed_at timestamptz not null,
  algorithm_version text not null,
  client_operation_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, client_operation_id)
);
create index vocabulary_review_events_user_word_idx
  on public.vocabulary_review_events (user_id, word_id, reviewed_at desc);

create table public.user_activity_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date date not null,
  time_zone text not null check (length(time_zone) between 1 and 100),
  active_seconds integer not null default 0 check (active_seconds >= 0),
  xp_earned integer not null default 0 check (xp_earned >= 0),
  activity_count integer not null default 0 check (activity_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, local_date)
);

create table public.xp_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null check (amount <> 0),
  reason text not null,
  source_type text not null,
  source_id text not null,
  idempotency_key uuid not null,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);
create index xp_ledger_user_created_idx on public.xp_ledger (user_id, created_at desc);

create table public.coin_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount bigint not null check (amount <> 0),
  reason text not null,
  source_type text not null,
  source_id text not null,
  idempotency_key uuid not null,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);
create index coin_ledger_user_created_idx on public.coin_ledger (user_id, created_at desc);

create table public.user_inventory (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null,
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

create table public.reward_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reward_type text not null,
  reward_id text not null,
  claim_period date,
  idempotency_key uuid not null,
  claimed_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  unique (user_id, idempotency_key)
);
create index reward_claims_user_claimed_idx on public.reward_claims (user_id, claimed_at desc);

create table public.user_unlocks (
  user_id uuid not null references auth.users(id) on delete cascade,
  unlock_type text not null,
  unlock_id text not null,
  unlocked_at timestamptz not null default now(),
  source_claim_id uuid references public.reward_claims(id) on delete set null,
  primary key (user_id, unlock_type, unlock_id)
);
create index user_unlocks_user_unlocked_idx on public.user_unlocks (user_id, unlocked_at desc);

create table public.user_story_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  story_id text not null,
  content_revision text not null,
  status text not null check (status in ('not_started','in_progress','completed')),
  last_position integer not null default 0 check (last_position >= 0),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, story_id, content_revision)
);
create index user_story_progress_user_updated_idx on public.user_story_progress (user_id, updated_at desc);

create table public.user_dialogue_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  dialogue_id text not null,
  content_revision text not null,
  status text not null check (status in ('not_started','in_progress','completed')),
  best_score numeric(5,2) check (best_score is null or best_score between 0 and 100),
  completion_count integer not null default 0 check (completion_count >= 0),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, dialogue_id, content_revision)
);
create index user_dialogue_progress_user_updated_idx on public.user_dialogue_progress (user_id, updated_at desc);

create table public.user_achievements (
  user_id uuid not null references auth.users(id) on delete cascade,
  achievement_id text not null,
  achievement_revision text not null,
  unlocked_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  primary key (user_id, achievement_id, achievement_revision)
);

create table public.daily_task_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id text not null,
  task_date date not null,
  time_zone text not null check (length(time_zone) between 1 and 100),
  progress_value numeric(12,3) not null default 0 check (progress_value >= 0),
  status text not null check (status in ('available','in_progress','completed','claimed','expired')),
  completed_at timestamptz,
  claimed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, task_id, task_date)
);
create index daily_task_progress_user_date_status_idx
  on public.daily_task_progress (user_id, task_date, status);

create table public.user_entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entitlement_key text not null,
  status text not null check (status in ('active','expired','revoked','pending')),
  valid_from timestamptz not null,
  valid_until timestamptz,
  source text not null,
  provider_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (valid_until is null or valid_until > valid_from)
);
create unique index user_entitlements_provider_ref_uidx
  on public.user_entitlements (source, provider_reference)
  where provider_reference is not null;
create index user_entitlements_user_status_idx
  on public.user_entitlements (user_id, status, valid_until);

create table public.account_import_batches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_kind text not null check (source_kind in ('guest_snapshot','legacy_account_snapshot')),
  source_fingerprint text not null,
  schema_version integer not null check (schema_version > 0),
  status text not null check (status in ('started','validated','applied','rejected')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  summary jsonb not null default '{}'::jsonb check (jsonb_typeof(summary) = 'object'),
  unique (user_id, source_kind, source_fingerprint)
);
create index account_import_batches_user_started_idx
  on public.account_import_batches (user_id, started_at desc);

create table public.account_import_items (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.account_import_batches(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  domain text not null,
  source_key text not null,
  outcome text not null check (outcome in ('inserted','merged','skipped','rejected')),
  reason_code text,
  created_at timestamptz not null default now(),
  unique (batch_id, domain, source_key)
);
create index account_import_items_user_batch_idx on public.account_import_items (user_id, batch_id);

create table public.user_operation_receipts (
  user_id uuid not null references auth.users(id) on delete cascade,
  operation_id uuid not null,
  operation_type text not null,
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  created_at timestamptz not null default now(),
  primary key (user_id, operation_id)
);
create index user_operation_receipts_user_created_idx
  on public.user_operation_receipts (user_id, created_at desc);

do $$
declare
  t text;
begin
  foreach t in array array[
    'lesson_attempts','lesson_node_progress','vocabulary_learning_state',
    'vocabulary_review_state','vocabulary_review_events','user_activity_days',
    'xp_ledger','coin_ledger','user_inventory','reward_claims','user_unlocks',
    'user_story_progress','user_dialogue_progress','user_achievements',
    'daily_task_progress','user_entitlements','account_import_batches',
    'account_import_items','user_operation_receipts'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      t || '_select_own', t
    );
  end loop;

  foreach t in array array[
    'lesson_attempts','lesson_node_progress','vocabulary_learning_state',
    'vocabulary_review_state','vocabulary_review_events','user_story_progress',
    'user_dialogue_progress'
  ] loop
    execute format('grant insert on table public.%I to authenticated', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)',
      t || '_insert_own', t
    );
  end loop;

  foreach t in array array[
    'lesson_node_progress','vocabulary_learning_state','vocabulary_review_state',
    'user_story_progress','user_dialogue_progress'
  ] loop
    execute format('grant update on table public.%I to authenticated', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      t || '_update_own', t
    );
  end loop;

  foreach t in array array[
    'lesson_node_progress','vocabulary_learning_state','vocabulary_review_state',
    'user_inventory','user_story_progress','user_dialogue_progress',
    'daily_task_progress','user_entitlements'
  ] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t);
  end loop;
end
$$;
