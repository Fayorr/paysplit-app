-- Fixes from the live test:
-- 1. A pay cycle (Lagos calendar month) triggers at most one automatic split (FR-18, FR-28).
-- 2. A split's status follows its transfers: pending, successful, partially completed or failed (FR-19).
-- 3. Totals count only money that actually reached a wallet or a beneficiary.

alter table public.monnify_sandbox_split_runs add column pay_cycle text;

-- Keep the first automatic split of each cycle; earlier duplicates stay as history without a cycle claim.
update public.monnify_sandbox_split_runs r set pay_cycle = c.cycle
from (
  select r2.user_id, r2.deposit_id, to_char(l.created_at at time zone 'Africa/Lagos', 'YYYY-MM') as cycle,
    row_number() over (
      partition by r2.user_id, to_char(l.created_at at time zone 'Africa/Lagos', 'YYYY-MM')
      order by (r2.result->>'executedAt')::timestamptz, r2.deposit_id
    ) as position
  from public.monnify_sandbox_split_runs r2
    join public.monnify_sandbox_ledger l on (l.user_id, l.id) = (r2.user_id, r2.deposit_id)
  where r2.trigger = 'automatic'
) c
where (r.user_id, r.deposit_id) = (c.user_id, c.deposit_id) and c.position = 1;

create unique index monnify_sandbox_split_runs_cycle_idx
  on public.monnify_sandbox_split_runs (user_id, pay_cycle) where trigger = 'automatic';

-- Review can now target one deposit. Without a deposit it keeps choosing the oldest eligible one.
drop function public.confirm_monnify_sandbox_split(uuid, uuid, text, text);
drop function public.review_monnify_sandbox_split(uuid);

create function public.review_monnify_sandbox_split(p_user_id uuid, p_deposit_id uuid default null)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  deposit record;
  rule record;
  available bigint;
  requested bigint;
  allocated bigint;
  outcome text;
  allocations jsonb := '[]'::jsonb;
  review jsonb;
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

  if not found then
    raise sqlstate 'PS007' using message = 'No eligible sandbox deposit.';
  end if;

  available := deposit.available_minor;
  for rule in
    select r.*, coalesce(w.name, b.name) as destination_name
    from public.split_rules r
      left join public.wallets w on w.id = r.wallet_id and w.user_id = r.user_id
      left join public.beneficiaries b on b.id = r.beneficiary_id and b.user_id = r.user_id
    where r.user_id = p_user_id and r.status = 'active'
    order by r.priority, r.created_at, r.wallet_id nulls last, r.beneficiary_id
  loop
    requested := case rule.allocation_method when 'fixed' then rule.allocation_value
      else deposit.amount_minor * rule.allocation_value / 10000 end;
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
    'depositId', deposit.id,
    'depositAt', deposit.created_at,
    'amountMinor', deposit.amount_minor,
    'availableMinor', deposit.available_minor,
    'allocatedMinor', deposit.available_minor - available,
    'remainingMinor', available,
    'allocations', allocations
  );
  return review || jsonb_build_object('reviewToken', encode(sha256(convert_to(review::text, 'UTF8')), 'hex'));
end;
$$;

create function public.confirm_monnify_sandbox_split(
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

  select * into prior from public.monnify_sandbox_split_runs
    where (user_id, deposit_id) = (p_user_id, p_deposit_id);
  if found then
    if prior.review_token is distinct from p_review_token then
      raise sqlstate 'PS009' using message = 'This deposit has already been split.';
    end if;
    return prior.result;
  end if;

  if p_trigger = 'automatic' then
    select to_char(created_at at time zone 'Africa/Lagos', 'YYYY-MM') into cycle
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
  insert into public.monnify_sandbox_split_runs (user_id, deposit_id, review_token, result, trigger, pay_cycle)
    values (p_user_id, p_deposit_id, p_review_token, result, p_trigger, cycle);
  return result;
end;
$$;

-- Per split: the latest status of each beneficiary transfer it started, and the overall FR-19 status.
create function public.split_run_outcome(p_result jsonb)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with allocations as (
    select a as item,
      (p_result->'movementIds'->>((a->'destination'->>'kind') || ':' || (a->'destination'->>'id')))::uuid as movement_id
    from jsonb_array_elements(p_result->'allocations') a
  ), joined as (
    select item, movement_id,
      case
        when item->>'outcome' <> 'planned' then 'skipped'
        when item->'destination'->>'kind' = 'wallet' then 'successful'
        -- Splits recorded before transfers existed settled as simulated disbursements.
        when movement_id is null then 'successful'
        else coalesce((select status from public.beneficiary_transfers t where t.id = movement_id), 'successful')
      end as status
    from allocations
  )
  select jsonb_build_object(
    'status', case
      when count(*) filter (where status in ('pending', 'processing', 'retrying')) > 0 then 'pending'
      when count(*) filter (where status <> 'successful') = 0 then 'successful'
      when count(*) filter (where status = 'successful') > 0 then 'partially_completed'
      else 'failed' end,
    'deliveredMinor', coalesce(sum((item->>'allocatedMinor')::bigint) filter (where status = 'successful'), 0),
    'transferStatuses', coalesce(jsonb_object_agg(movement_id::text, status) filter (
      where movement_id is not null and item->'destination'->>'kind' = 'beneficiary'), '{}'::jsonb)
  )
  from joined
$$;

drop function public.read_monnify_sandbox_insights(uuid);
drop function public.read_monnify_sandbox_activity(uuid, text, uuid, text, timestamptz, text, uuid, integer, text, timestamptz, timestamptz);
drop view public.monnify_sandbox_history;

create view public.monnify_sandbox_history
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
  select r.user_id, r.deposit_id, (r.result->>'executedAt')::timestamptz, 'split',
    null::uuid, 'Salary split', (r.result->>'allocatedMinor')::bigint,
    r.result || jsonb_build_object('outcome', o.outcome),
    o.outcome->>'status', null, null, r.trigger
  from public.monnify_sandbox_split_runs r
    cross join lateral (select public.split_run_outcome(r.result) as outcome) o;

revoke all on public.monnify_sandbox_history from public, anon, authenticated, service_role;
grant select on public.monnify_sandbox_history to service_role;

create function public.read_monnify_sandbox_activity(
  p_user_id uuid,
  p_kind text default null,
  p_wallet_id uuid default null,
  p_query text default '',
  p_before_at timestamptz default null,
  p_before_kind text default null,
  p_before_id uuid default null,
  p_limit integer default 26,
  p_status text default null,
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', entry.id,
    'kind', entry.kind,
    'createdAt', entry.created_at,
    'destinationName', entry.destination_name,
    'amountMinor', entry.amount_minor,
    'split', entry.split,
    'status', entry.status,
    'providerReference', entry.provider_reference,
    'source', entry.source,
    'trigger', entry.trigger
  ) order by entry.created_at desc, entry.kind desc, entry.id desc), '[]'::jsonb)
  from (
    select id, kind, created_at, destination_name, amount_minor, split, status, provider_reference, source, trigger
    from public.monnify_sandbox_history
    where user_id = p_user_id
      and (p_kind is null or kind = p_kind)
      and (p_status is null or status = p_status)
      and (p_from is null or created_at >= p_from)
      and (p_to is null or created_at < p_to)
      and (p_wallet_id is null or (kind = 'wallet' and destination_id = p_wallet_id))
      and (p_before_at is null or (created_at, kind, id) < (p_before_at, p_before_kind, p_before_id))
      and (p_query = '' or strpos(lower(concat_ws(' ', id, destination_name, kind, provider_reference)), lower(p_query)) > 0)
    order by created_at desc, kind desc, id desc
    limit least(greatest(p_limit, 1), 500)
  ) entry
$$;

-- Beneficiary totals count only transfers the provider settled. Money still in flight or held after a
-- failure is reported separately as pendingPayoutMinor, never as sent.
create function public.read_monnify_sandbox_insights(p_user_id uuid)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with months as (
    select generate_series(
      date_trunc('month', now() at time zone 'Africa/Lagos') - interval '8 months',
      date_trunc('month', now() at time zone 'Africa/Lagos'),
      interval '1 month'
    ) as month
  ), legs as (
    select date_trunc('month', created_at at time zone 'Africa/Lagos') as month, account, transaction_kind, debit_minor
    from public.ledger_entries where user_id = p_user_id
  ), ledger_months as (
    select month,
      coalesce(sum(debit_minor) filter (where transaction_kind = 'salary_receipt' and account = 'salary'), 0) as deposited,
      coalesce(sum(debit_minor) filter (where transaction_kind = 'wallet_allocation'), 0) as wallet,
      coalesce(sum(debit_minor) filter (where transaction_kind = 'transfer_settlement' and account = 'beneficiary_payouts'), 0) as beneficiary
    from legs group by 1
  ), totals as (
    select coalesce(sum(deposited), 0) as deposited,
      coalesce(sum(wallet), 0) as wallet,
      coalesce(sum(beneficiary), 0) as beneficiary
    from ledger_months
  ), splits as (
    select coalesce(sum((public.split_run_outcome(result)->>'deliveredMinor')::bigint), 0) as delivered
    from public.monnify_sandbox_split_runs where user_id = p_user_id
  )
  select jsonb_build_object(
    'salaryBalanceMinor', public.sandbox_salary_balance(p_user_id),
    'depositedMinor', totals.deposited,
    'walletMinor', totals.wallet,
    'beneficiaryMinor', totals.beneficiary,
    'pendingPayoutMinor', public.ledger_balance(p_user_id, 'payout_clearing'),
    'splitAllocatedMinor', splits.delivered,
    'months', (
      select jsonb_agg(jsonb_build_object(
        'month', to_char(months.month, 'YYYY-MM'),
        'depositedMinor', coalesce(ledger_months.deposited, 0),
        'walletMinor', coalesce(ledger_months.wallet, 0),
        'beneficiaryMinor', coalesce(ledger_months.beneficiary, 0)
      ) order by months.month)
      from months left join ledger_months using (month)
    ),
    'recentActivity', public.read_monnify_sandbox_activity(p_user_id, p_limit => 8)
  )
  from totals cross join splits
  where exists (select 1 from public.monnify_sandbox_accounts where user_id = p_user_id)
$$;

revoke all on function public.review_monnify_sandbox_split(uuid, uuid),
  public.confirm_monnify_sandbox_split(uuid, uuid, text, text),
  public.split_run_outcome(jsonb),
  public.read_monnify_sandbox_activity(uuid, text, uuid, text, timestamptz, text, uuid, integer, text, timestamptz, timestamptz),
  public.read_monnify_sandbox_insights(uuid)
  from public, anon, authenticated;
grant execute on function public.review_monnify_sandbox_split(uuid, uuid),
  public.confirm_monnify_sandbox_split(uuid, uuid, text, text),
  public.split_run_outcome(jsonb),
  public.read_monnify_sandbox_activity(uuid, text, uuid, text, timestamptz, text, uuid, integer, text, timestamptz, timestamptz),
  public.read_monnify_sandbox_insights(uuid)
  to service_role;
grant update (pay_cycle) on public.monnify_sandbox_split_runs to service_role;
