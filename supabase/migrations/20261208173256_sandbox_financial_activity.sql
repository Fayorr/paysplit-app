-- Movement rows keep their original destination names. Split rows keep the rule snapshots.
create view public.monnify_sandbox_history
with (security_invoker = true)
as
  select
    user_id, id, created_at,
    case kind when 'simulated_deposit' then 'deposit'
      when 'simulated_wallet_allocation' then 'wallet' else 'beneficiary' end as kind,
    coalesce(wallet_id, beneficiary_id) as destination_id,
    coalesce(wallet_name, beneficiary_name, 'Salary account') as destination_name,
    amount_minor,
    null::jsonb as split
  from public.monnify_sandbox_ledger
  union all
  select user_id, deposit_id, (result->>'executedAt')::timestamptz, 'split',
    null::uuid, 'Salary split', (result->>'allocatedMinor')::bigint, result
  from public.monnify_sandbox_split_runs;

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
  p_limit integer default 26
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
    'split', entry.split
  ) order by entry.created_at desc, entry.kind desc, entry.id desc), '[]'::jsonb)
  from (
    select id, kind, created_at, destination_name, amount_minor, split
    from public.monnify_sandbox_history
    where user_id = p_user_id
      and (p_kind is null or kind = p_kind)
      and (p_wallet_id is null or (kind = 'wallet' and destination_id = p_wallet_id))
      and (p_before_at is null or (created_at, kind, id) < (p_before_at, p_before_kind, p_before_id))
      and (p_query = '' or strpos(lower(concat_ws(' ', id, destination_name, kind)), lower(p_query)) > 0)
    order by created_at desc, kind desc, id desc
    limit least(greatest(p_limit, 1), 26)
  ) entry
$$;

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
  ), ledger_months as (
    select date_trunc('month', created_at at time zone 'Africa/Lagos') as month,
      coalesce(sum(amount_minor) filter (where kind = 'simulated_deposit'), 0) as deposited,
      coalesce(sum(amount_minor) filter (where kind = 'simulated_wallet_allocation'), 0) as wallet,
      coalesce(sum(amount_minor) filter (where kind = 'simulated_disbursement'), 0) as beneficiary
    from public.monnify_sandbox_ledger where user_id = p_user_id
    group by 1
  ), totals as (
    select coalesce(sum(deposited), 0) as deposited,
      coalesce(sum(wallet), 0) as wallet,
      coalesce(sum(beneficiary), 0) as beneficiary
    from ledger_months
  ), splits as (
    select coalesce(sum((result->>'allocatedMinor')::bigint), 0) as allocated
    from public.monnify_sandbox_split_runs where user_id = p_user_id
  )
  select jsonb_build_object(
    'salaryBalanceMinor', totals.deposited - totals.wallet - totals.beneficiary,
    'depositedMinor', totals.deposited,
    'walletMinor', totals.wallet,
    'beneficiaryMinor', totals.beneficiary,
    'splitAllocatedMinor', splits.allocated,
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

revoke all on function public.read_monnify_sandbox_activity(uuid, text, uuid, text, timestamptz, text, uuid, integer),
  public.read_monnify_sandbox_insights(uuid)
  from public, anon, authenticated;
grant execute on function public.read_monnify_sandbox_activity(uuid, text, uuid, text, timestamptz, text, uuid, integer),
  public.read_monnify_sandbox_insights(uuid)
  to service_role;
