-- Run Now splits the salary account's current balance.
--
-- Pay Salary and Monnify payments still split each deposit automatically (unchanged). Run Now keeps
-- splitting the oldest unsplit deposit when there is one; when every deposit has been split, it now
-- reviews and splits the money still sitting in the salary account. Percentage rules apply to that
-- balance, fixed rules take their amount, and rules are funded in priority order as before.
--
-- A balance split has no deposit of its own, so split runs get their own id (run_id). Existing runs
-- keep run_id = deposit_id, so history ids and links do not change. A deposit is still split at most
-- once (unique deposit_id), and a balance run's id is derived from the ledger state it was reviewed
-- against, so a repeated confirmation returns the first result instead of splitting twice.

alter table public.monnify_sandbox_split_runs add column run_id uuid;
update public.monnify_sandbox_split_runs set run_id = deposit_id;
alter table public.monnify_sandbox_split_runs alter column run_id set not null;
alter table public.monnify_sandbox_split_runs drop constraint monnify_sandbox_split_runs_pkey;
alter table public.monnify_sandbox_split_runs add primary key (user_id, run_id);
alter table public.monnify_sandbox_split_runs alter column deposit_id drop not null;
create unique index monnify_sandbox_split_runs_deposit_idx
  on public.monnify_sandbox_split_runs (user_id, deposit_id) where deposit_id is not null;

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
    run_id := md5(p_user_id::text || ':salary-balance:' || coalesce(latest.id::text, '') || ':' || available::text)::uuid;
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

create or replace function public.confirm_monnify_sandbox_split(
  p_user_id uuid, p_deposit_id uuid, p_review_token text, p_trigger text default 'manual'
)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  prior public.monnify_sandbox_split_runs;
  review jsonb;
  result jsonb;
  cycle text;
begin
  if p_trigger not in ('manual', 'automatic') then
    raise sqlstate 'PS010' using message = 'Unknown split trigger.';
  end if;

  -- Deposits, direct disbursements, and split executions all serialize against this account row.
  perform 1 from public.monnify_sandbox_accounts where user_id = p_user_id for update;
  if not found then
    raise sqlstate 'PS002' using message = 'No linked sandbox account.';
  end if;

  -- p_deposit_id is the run id from the review: a deposit id, or a salary-balance run id.
  select * into prior from public.monnify_sandbox_split_runs
    where (user_id, run_id) = (p_user_id, p_deposit_id);
  if found then
    if prior.review_token is distinct from p_review_token then
      raise sqlstate 'PS009' using message = 'This deposit has already been split.';
    end if;
    return prior.result;
  end if;

  if p_trigger = 'automatic' then
    select case when source = 'admin_test' then 'admin:' || id::text
        else to_char(created_at at time zone 'Africa/Lagos', 'YYYY-MM') end into cycle
      from public.monnify_sandbox_ledger where (user_id, id) = (p_user_id, p_deposit_id);
    if exists (
      select 1 from public.monnify_sandbox_split_runs
      where user_id = p_user_id and trigger = 'automatic' and pay_cycle = cycle
    ) then
      raise sqlstate 'PS012' using message = 'This pay cycle has already been split automatically.';
    end if;
  end if;

  review := public.review_monnify_sandbox_split(p_user_id, p_deposit_id);
  if (review->>'depositId')::uuid is distinct from p_deposit_id
    or (review->>'reviewToken') is distinct from p_review_token then
    raise sqlstate 'PS010' using message = 'The review has changed.';
  end if;
  if p_trigger = 'automatic' and review->>'basis' <> 'deposit' then
    raise sqlstate 'PS007' using message = 'No eligible sandbox deposit.';
  end if;
  if (review->>'allocatedMinor')::bigint = 0 then
    raise sqlstate 'PS011' using message = 'No allocations can be funded.';
  end if;

  with movements as (
    insert into public.monnify_sandbox_ledger
      (user_id, id, kind, amount_minor, beneficiary_id, beneficiary_name, wallet_id, wallet_name)
      select p_user_id, gen_random_uuid(),
        case when to_wallet then 'simulated_wallet_allocation' else 'simulated_disbursement' end,
        (item->>'allocatedMinor')::bigint,
        case when not to_wallet then destination_id end,
        case when not to_wallet then item->>'destinationName' end,
        case when to_wallet then destination_id end,
        case when to_wallet then item->>'destinationName' end
      from jsonb_array_elements(review->'allocations') as allocations(item)
        cross join lateral (
          select item->'destination'->>'kind' = 'wallet' as to_wallet,
            (item->'destination'->>'id')::uuid as destination_id
        ) d
      where item->>'outcome' = 'planned'
    returning id, kind, wallet_id, beneficiary_id
  )
  select (review - 'reviewToken') || jsonb_build_object(
    'executedAt', now(),
    'trigger', p_trigger,
    'movementIds', jsonb_object_agg(
      (case kind when 'simulated_wallet_allocation' then 'wallet' else 'beneficiary' end)
        || ':' || coalesce(wallet_id, beneficiary_id)::text,
      id
    )
  ) into result from movements;
  insert into public.monnify_sandbox_split_runs (user_id, run_id, deposit_id, review_token, result, trigger, pay_cycle)
    values (p_user_id, p_deposit_id,
      case when review->>'basis' = 'deposit' then p_deposit_id end,
      p_review_token, result, p_trigger, cycle);
  return result;
end;
$$;

-- History lists each split run once, by its run id (the deposit id for deposit splits, as before).
create or replace view public.monnify_sandbox_history
with (security_invoker = true)
as
  select
    l.user_id, l.id, l.created_at,
    case l.kind when 'simulated_deposit' then 'deposit'
      when 'simulated_wallet_allocation' then 'wallet' else 'beneficiary' end as kind,
    coalesce(l.wallet_id, l.beneficiary_id) as destination_id,
    coalesce(l.wallet_name, l.beneficiary_name, 'Salary account') as destination_name,
    l.amount_minor,
    null::jsonb as split,
    coalesce(t.status, 'successful') as status,
    coalesce(l.provider_reference, t.provider_reference) as provider_reference,
    l.source,
    null::text as trigger
  from public.monnify_sandbox_ledger l
    left join public.beneficiary_transfers t on t.id = l.id
  union all
  select r.user_id, r.run_id, (r.result->>'executedAt')::timestamptz, 'split',
    null::uuid, 'Salary split', (r.result->>'allocatedMinor')::bigint,
    r.result || jsonb_build_object('outcome', o.outcome),
    o.outcome->>'status', null, null, r.trigger
  from public.monnify_sandbox_split_runs r
    cross join lateral (select public.split_run_outcome(r.result) as outcome) o;
