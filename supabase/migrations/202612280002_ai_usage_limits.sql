-- Daily per-user AI request quota. The service-role-only RPC is called by the Edge Function.
create table if not exists public.ai_usage_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_events_user_day_idx
  on public.ai_usage_events (user_id, created_at desc);
alter table public.ai_usage_events enable row level security;
revoke all on public.ai_usage_events from anon, authenticated;
grant usage, select on sequence public.ai_usage_events_id_seq to service_role;

create or replace function public.consume_ai_request(p_user_id uuid, p_daily_limit integer default 30)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_count integer;
begin
  if p_user_id is null or p_daily_limit < 1 then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  select count(*) into request_count
  from public.ai_usage_events
  where user_id = p_user_id
    and created_at >= date_trunc('day', now());
  if request_count >= p_daily_limit then return false; end if;
  insert into public.ai_usage_events (user_id) values (p_user_id);
  return true;
end;
$$;
revoke all on function public.consume_ai_request(uuid, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_request(uuid, integer) to service_role;
