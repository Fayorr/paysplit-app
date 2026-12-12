-- Run Now's salary-balance run id was an md5 hash cast to uuid, which has arbitrary version and
-- variant bits, so the API's strict UUID check rejected the confirmation ("Invalid UUID"). The id is
-- now shaped as a version-4 UUID. Only the review function changes; no data changes.

create or replace function public.review_monnify_sandbox_split(p_user_id uuid, p_deposit_id uuid default null)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  deposit record;
  rule record;
  base bigint;
  available bigint;
  requested bigint;
  allocated bigint;
  outcome text;
  allocations jsonb := '[]'::jsonb;
  review jsonb;
  basis text := 'deposit';
  run_id uuid;
  as_of timestamptz;
  latest record;
  start_available bigint;
begin
  if not exists (select 1 from public.monnify_sandbox_accounts where user_id = p_user_id) then
    raise sqlstate 'PS002' using message = 'No linked sandbox account.';
  end if;

  -- Debits use the oldest funds first. Later deposits cannot make an older, spent deposit eligible again.
  with balance as (
    select public.sandbox_salary_balance(p_user_id) as amount
  ), deposits as (
    select l.id, l.created_at, l.amount_minor,
      least(l.amount_minor, balance.amount - coalesce(sum(l.amount_minor) over (
        order by l.created_at, l.id rows between 1 following and unbounded following
      ), 0))::bigint as available_minor
    from public.monnify_sandbox_ledger l cross join balance
    where l.user_id = p_user_id and l.kind = 'simulated_deposit'
  )
  select d.* into deposit from deposits d
    where d.available_minor > 0
      and (p_deposit_id is null or d.id = p_deposit_id)
      and not exists (
        select 1 from public.monnify_sandbox_split_runs r where (r.user_id, r.deposit_id) = (p_user_id, d.id)
      )
    order by d.created_at, d.id limit 1;

  if found then
    run_id := deposit.id;
    as_of := deposit.created_at;
    base := deposit.amount_minor;
    available := deposit.available_minor;
    start_available := available;
  else
    -- Every deposit has been split: review the salary balance itself. Its id is tied to the latest
    -- ledger movement and the balance, so it changes as soon as any money moves.
    basis := 'balance';
    available := public.sandbox_salary_balance(p_user_id);
    select l.id, l.created_at into latest from public.monnify_sandbox_ledger l
      where l.user_id = p_user_id order by l.created_at desc, l.id desc limit 1;
    -- Shaped as an RFC 4122 version-4 UUID (version and variant bits set) so strict UUID checks accept it.
    run_id := overlay(overlay(
      md5(p_user_id::text || ':salary-balance:' || coalesce(latest.id::text, '') || ':' || available::text)
      placing '4' from 13) placing '8' from 17)::uuid;
    if p_deposit_id is not null and p_deposit_id is distinct from run_id then
      raise sqlstate 'PS007' using message = 'No eligible sandbox deposit.';
    end if;
    if available <= 0 then
      raise sqlstate 'PS013' using message = 'The salary account balance is empty.';
    end if;
    as_of := coalesce(latest.created_at, now());
    base := available;
    start_available := available;
  end if;

  for rule in
    select r.*, coalesce(w.name, b.name) as destination_name
    from public.split_rules r
      left join public.wallets w on w.id = r.wallet_id and w.user_id = r.user_id
      left join public.beneficiaries b on b.id = r.beneficiary_id and b.user_id = r.user_id
    where r.user_id = p_user_id and r.status = 'active'
    order by r.priority, r.created_at, r.wallet_id nulls last, r.beneficiary_id
  loop
    requested := case rule.allocation_method when 'fixed' then rule.allocation_value
      else base * rule.allocation_value / 10000 end;
    outcome := case when requested = 0 then 'below_one_kobo'
      when requested > available then 'insufficient_funds'
      else 'planned' end;
    allocated := case outcome when 'planned' then requested else 0 end;
    allocations := allocations || jsonb_build_array(jsonb_build_object(
      'destination', jsonb_build_object(
        'kind', case when rule.wallet_id is null then 'beneficiary' else 'wallet' end,
        'id', coalesce(rule.wallet_id, rule.beneficiary_id)
      ),
      'destinationName', rule.destination_name,
      'ruleName', rule.name,
      'priority', rule.priority,
      'requestedMinor', requested,
      'allocatedMinor', allocated,
      'availableBeforeMinor', available,
      'outcome', outcome
    ));
    available := available - allocated;
  end loop;

  if jsonb_array_length(allocations) = 0 then
    raise sqlstate 'PS008' using message = 'No active split rules.';
  end if;

  review := jsonb_build_object(
    'depositId', run_id,
    'depositAt', as_of,
    'basis', basis,
    'amountMinor', base,
    'availableMinor', start_available,
    'allocatedMinor', start_available - available,
    'remainingMinor', available,
    'allocations', allocations
  );
  return review || jsonb_build_object('reviewToken', encode(sha256(convert_to(review::text, 'UTF8')), 'hex'));
end;
$$;
