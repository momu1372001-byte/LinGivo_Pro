-- Trusted reward issuance only. Browser clients cannot execute this RPC.
create unique index if not exists reward_claims_user_reward_period_uidx
  on public.reward_claims (user_id, reward_type, reward_id, claim_period) nulls not distinct;

create or replace function public.apply_economy_reward(
  p_user_id uuid,
  p_reward_type text,
  p_reward_id text,
  p_claim_period date,
  p_xp_delta integer,
  p_coin_delta bigint,
  p_inventory_delta jsonb,
  p_idempotency_key uuid,
  p_source_type text,
  p_source_id text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $lingivo_economy$
declare
  v_request jsonb;
  v_existing public.reward_claims%rowtype;
  v_claim_id uuid;
  v_item record;
begin
  if p_user_id is null or p_idempotency_key is null
    or nullif(pg_catalog.btrim(p_reward_type), '') is null
    or nullif(pg_catalog.btrim(p_reward_id), '') is null
    or nullif(pg_catalog.btrim(p_source_type), '') is null
    or nullif(pg_catalog.btrim(p_source_id), '') is null
    or nullif(pg_catalog.btrim(p_reason), '') is null then
    raise exception 'Reward identity and provenance are required' using errcode = '22023';
  end if;

  if p_xp_delta is null or p_xp_delta < 0 or p_xp_delta > 100000
    or p_coin_delta is null or p_coin_delta < 0 or p_coin_delta > 1000000000
    or p_inventory_delta is null
    or pg_catalog.jsonb_typeof(p_inventory_delta) <> 'object' then
    raise exception 'Invalid reward amounts or inventory payload' using errcode = '22023';
  end if;

  if exists (
    select 1
    from pg_catalog.jsonb_each(p_inventory_delta) e
    where nullif(pg_catalog.btrim(e.key), '') is null
      or pg_catalog.jsonb_typeof(e.value) <> 'number'
      or (e.value #>> '{}') !~ '^[1-9][0-9]*$'
      or (e.value #>> '{}')::numeric > 2147483647
  ) then
    raise exception 'Inventory rewards must be positive integer quantities' using errcode = '22023';
  end if;

  if p_xp_delta = 0 and p_coin_delta = 0 and p_inventory_delta = '{}'::jsonb then
    raise exception 'A reward must contain at least one positive grant' using errcode = '22023';
  end if;

  v_request := pg_catalog.jsonb_build_object(
    'reward_type', p_reward_type,
    'reward_id', p_reward_id,
    'claim_period', p_claim_period,
    'xp_delta', p_xp_delta,
    'coin_delta', p_coin_delta,
    'inventory_delta', p_inventory_delta,
    'source_type', p_source_type,
    'source_id', p_source_id,
    'reason', p_reason
  );

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':' || p_idempotency_key::text, 0)
  );

  select * into v_existing
  from public.reward_claims
  where user_id = p_user_id and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.metadata -> 'request' is distinct from v_request then
      raise exception 'Idempotency key was already used for a different reward' using errcode = '22023';
    end if;
    return v_existing.metadata || pg_catalog.jsonb_build_object(
      'claim_id', v_existing.id,
      'already_applied', true
    );
  end if;

  if exists (
    select 1 from public.reward_claims
    where user_id = p_user_id
      and reward_type = p_reward_type
      and reward_id = p_reward_id
      and claim_period is not distinct from p_claim_period
  ) then
    raise exception 'Reward was already claimed for this period' using errcode = '22023';
  end if;

  insert into public.reward_claims (
    user_id, reward_type, reward_id, claim_period, idempotency_key, metadata
  ) values (
    p_user_id, p_reward_type, p_reward_id, p_claim_period, p_idempotency_key,
    pg_catalog.jsonb_build_object('request', v_request)
  ) returning id into v_claim_id;

  if p_xp_delta > 0 then
    insert into public.xp_ledger (
      user_id, amount, reason, source_type, source_id, idempotency_key, metadata
    ) values (
      p_user_id, p_xp_delta, p_reason, p_source_type, p_source_id, p_idempotency_key,
      pg_catalog.jsonb_build_object('claim_id', v_claim_id, 'reward_id', p_reward_id)
    );
  end if;

  if p_coin_delta > 0 then
    insert into public.coin_ledger (
      user_id, amount, reason, source_type, source_id, idempotency_key, metadata
    ) values (
      p_user_id, p_coin_delta, p_reason, p_source_type, p_source_id, p_idempotency_key,
      pg_catalog.jsonb_build_object('claim_id', v_claim_id, 'reward_id', p_reward_id)
    );
  end if;

  for v_item in
    select e.key as item_id, (e.value #>> '{}')::integer as quantity
    from pg_catalog.jsonb_each(p_inventory_delta) e
  loop
    insert into public.user_inventory (user_id, item_id, quantity)
    values (p_user_id, v_item.item_id, v_item.quantity)
    on conflict (user_id, item_id) do update
      set quantity = public.user_inventory.quantity + excluded.quantity,
          updated_at = pg_catalog.clock_timestamp();
  end loop;

  return pg_catalog.jsonb_build_object(
    'claim_id', v_claim_id,
    'reward_type', p_reward_type,
    'reward_id', p_reward_id,
    'xp_delta', p_xp_delta,
    'coin_delta', p_coin_delta,
    'inventory_delta', p_inventory_delta,
    'already_applied', false
  );
end;
$lingivo_economy$;

revoke all on function public.apply_economy_reward(
  uuid, text, text, date, integer, bigint, jsonb, uuid, text, text, text
) from public, anon, authenticated;
grant execute on function public.apply_economy_reward(
  uuid, text, text, date, integer, bigint, jsonb, uuid, text, text, text
) to service_role;
comment on function public.apply_economy_reward(
  uuid, text, text, date, integer, bigint, jsonb, uuid, text, text, text
) is 'Atomic, idempotent trusted reward issuance. Execute only from a server-side trusted component after validating the reward source.';
