-- PRD FR-27 and FR-28: every movement posts balanced debit and credit legs, balances are derived from
-- those legs, and every beneficiary movement becomes a provider transfer with its own idempotent reference.
--
-- Accounts (debit-normal, balance = debits - credits):
--   salary                 the customer's salary collection account
--   wallet:<uuid>          an internal PaySplit wallet
--   payout_clearing        money committed to a beneficiary transfer that the provider has not settled
--   beneficiary_payouts    money the provider confirmed as paid out to beneficiaries
--   external_collections   the provider side of confirmed salary receipts (credit balance)

create table public.ledger_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  transaction_id uuid not null,
  transaction_kind text not null check (transaction_kind in (
    'salary_receipt', 'wallet_allocation', 'beneficiary_transfer', 'transfer_settlement', 'transfer_reversal'
  )),
  account text not null check (account ~ '^(salary|payout_clearing|beneficiary_payouts|external_collections|wallet:[0-9a-f-]{36})$'),
  debit_minor bigint not null default 0 check (debit_minor >= 0),
  credit_minor bigint not null default 0 check (credit_minor >= 0),
  created_at timestamptz not null default clock_timestamp(),
  check ((debit_minor > 0) <> (credit_minor > 0))
);

create index ledger_entries_balance_idx on public.ledger_entries (user_id, account);
create index ledger_entries_transaction_idx on public.ledger_entries (transaction_id);

alter table public.ledger_entries enable row level security;
-- Entries are append-only. Corrections are new reversing entries, never updates or deletes.
revoke all on public.ledger_entries from public, anon, authenticated, service_role;
grant select, insert on public.ledger_entries to service_role;

create function public.check_ledger_transaction_balanced()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if exists (
    select 1 from public.ledger_entries where transaction_id = new.transaction_id
    having sum(debit_minor) <> sum(credit_minor)
  ) then
    raise sqlstate 'PS020' using message = 'Ledger transaction is not balanced.';
  end if;
  return null;
end;
$$;

create constraint trigger ledger_entries_balanced
  after insert on public.ledger_entries
  deferrable initially deferred
  for each row execute function public.check_ledger_transaction_balanced();

create function public.post_ledger_pair(
  p_user_id uuid, p_transaction_id uuid, p_kind text, p_debit text, p_credit text, p_amount bigint, p_at timestamptz
)
returns void
language sql security invoker set search_path = ''
as $$
  insert into public.ledger_entries (user_id, transaction_id, transaction_kind, account, debit_minor, credit_minor, created_at)
  values (p_user_id, p_transaction_id, p_kind, p_debit, p_amount, 0, p_at),
         (p_user_id, p_transaction_id, p_kind, p_credit, 0, p_amount, p_at)
$$;

create function public.ledger_balance(p_user_id uuid, p_account text)
returns bigint
language sql stable security invoker set search_path = ''
as $$
  select coalesce(sum(debit_minor - credit_minor), 0)::bigint
    from public.ledger_entries where user_id = p_user_id and account = p_account
$$;

create or replace function public.sandbox_salary_balance(p_user_id uuid)
returns bigint
language sql stable security invoker set search_path = ''
as $$
  select public.ledger_balance(p_user_id, 'salary')
$$;

-- Beneficiary transfers: one per beneficiary movement, sent to the payout provider.
create table public.beneficiary_transfers (
  id uuid primary key,
  user_id uuid not null,
  beneficiary_id uuid not null,
  beneficiary_name text not null,
  bank_code text not null,
  bank_name text not null,
  account_number text not null check (account_number ~ '^[0-9]{10}$'),
  amount_minor bigint not null check (amount_minor > 0),
  split_deposit_id uuid,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'retrying', 'successful', 'failed', 'reversed')),
  provider text not null default 'flutterwave',
  attempts integer not null default 0,
  provider_reference text,
  provider_transfer_id text,
  provider_status text,
  last_error text,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  settled_at timestamptz,
  foreign key (user_id, id) references public.monnify_sandbox_ledger (user_id, id) on delete cascade
);

create index beneficiary_transfers_open_idx on public.beneficiary_transfers (status, updated_at)
  where status in ('pending', 'processing', 'retrying');
create index beneficiary_transfers_user_idx on public.beneficiary_transfers (user_id, created_at desc);

-- Each provider call is an attempt with its own idempotency reference. A reference is reused for a
-- retry of the same attempt and replaced only after the provider confirms that attempt failed.
create table public.beneficiary_transfer_attempts (
  transfer_id uuid not null references public.beneficiary_transfers (id) on delete cascade,
  attempt integer not null check (attempt > 0),
  reference text not null unique,
  status text not null check (status in ('sent', 'uncertain', 'successful', 'failed')),
  provider_status text,
  detail text,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (transfer_id, attempt)
);

alter table public.beneficiary_transfers enable row level security;
alter table public.beneficiary_transfer_attempts enable row level security;
revoke all on public.beneficiary_transfers, public.beneficiary_transfer_attempts
  from public, anon, authenticated, service_role;
grant select on public.beneficiary_transfers, public.beneficiary_transfer_attempts to service_role;
grant insert on public.beneficiary_transfers to service_role;
grant insert, update (status, provider_status, detail, updated_at) on public.beneficiary_transfer_attempts to service_role;
grant update (status, attempts, provider_reference, provider_transfer_id, provider_status, last_error, updated_at, settled_at)
  on public.beneficiary_transfers to service_role;

-- Posting legs for each movement row, in the same transaction as the movement.
create function public.post_movement_ledger_entries()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
declare
  beneficiary public.beneficiaries;
begin
  if new.kind = 'simulated_deposit' then
    perform public.post_ledger_pair(new.user_id, new.id, 'salary_receipt', 'salary', 'external_collections',
      new.amount_minor, new.created_at);
  elsif new.kind = 'simulated_wallet_allocation' then
    perform public.post_ledger_pair(new.user_id, new.id, 'wallet_allocation', 'wallet:' || new.wallet_id, 'salary',
      new.amount_minor, new.created_at);
  else
    perform public.post_ledger_pair(new.user_id, new.id, 'beneficiary_transfer', 'payout_clearing', 'salary',
      new.amount_minor, new.created_at);
    select * into beneficiary from public.beneficiaries where id = new.beneficiary_id and user_id = new.user_id;
    insert into public.beneficiary_transfers
      (id, user_id, beneficiary_id, beneficiary_name, bank_code, bank_name, account_number, amount_minor, created_at, updated_at)
    values (new.id, new.user_id, new.beneficiary_id, new.beneficiary_name, beneficiary.bank_code, beneficiary.bank_name,
      beneficiary.account_number, new.amount_minor, new.created_at, new.created_at);
  end if;
  return null;
end;
$$;

-- Movements recorded before this migration: legs are backfilled, and earlier simulated disbursements
-- are kept as settled simulated transfers so history and balances do not change.
insert into public.ledger_entries (user_id, transaction_id, transaction_kind, account, debit_minor, credit_minor, created_at)
select l.user_id, l.id, leg.kind, leg.account, leg.debit, leg.credit, l.created_at
from public.monnify_sandbox_ledger l
cross join lateral (values
  (case l.kind when 'simulated_deposit' then 'salary_receipt' when 'simulated_wallet_allocation' then 'wallet_allocation'
    else 'beneficiary_transfer' end,
   case l.kind when 'simulated_deposit' then 'salary' when 'simulated_wallet_allocation' then 'wallet:' || l.wallet_id
    else 'payout_clearing' end, l.amount_minor, 0::bigint),
  (case l.kind when 'simulated_deposit' then 'salary_receipt' when 'simulated_wallet_allocation' then 'wallet_allocation'
    else 'beneficiary_transfer' end,
   case l.kind when 'simulated_deposit' then 'external_collections' else 'salary' end, 0::bigint, l.amount_minor)
) as leg(kind, account, debit, credit);

insert into public.beneficiary_transfers
  (id, user_id, beneficiary_id, beneficiary_name, bank_code, bank_name, account_number, amount_minor,
   status, provider, provider_status, created_at, updated_at, settled_at)
select l.id, l.user_id, l.beneficiary_id, l.beneficiary_name, b.bank_code, b.bank_name, b.account_number, l.amount_minor,
  'successful', 'simulated', 'SIMULATED', l.created_at, l.created_at, l.created_at
from public.monnify_sandbox_ledger l join public.beneficiaries b on b.id = l.beneficiary_id
where l.kind = 'simulated_disbursement';

do $$
declare t record;
begin
  for t in select * from public.beneficiary_transfers where provider = 'simulated' loop
    perform public.post_ledger_pair(t.user_id, gen_random_uuid(), 'transfer_settlement', 'beneficiary_payouts',
      'payout_clearing', t.amount_minor, t.created_at);
  end loop;
end;
$$;

create trigger monnify_sandbox_ledger_post_entries
  after insert on public.monnify_sandbox_ledger
  for each row execute function public.post_movement_ledger_entries();

-- Record the provider's outcome for a transfer attempt and post the matching settlement legs.
create function public.settle_beneficiary_transfer(
  p_transfer_id uuid, p_outcome text, p_provider_status text, p_detail text
)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  transfer public.beneficiary_transfers;
begin
  select * into transfer from public.beneficiary_transfers where id = p_transfer_id for update;
  if not found then
    raise sqlstate 'PS021' using message = 'Transfer not found.';
  end if;
  if transfer.status in ('successful', 'reversed') then
    return to_jsonb(transfer);
  end if;

  if p_outcome = 'successful' then
    perform public.post_ledger_pair(transfer.user_id, gen_random_uuid(), 'transfer_settlement', 'beneficiary_payouts',
      'payout_clearing', transfer.amount_minor, clock_timestamp());
    update public.beneficiary_transfers set status = 'successful', provider_status = p_provider_status,
      last_error = null, updated_at = clock_timestamp(), settled_at = clock_timestamp()
      where id = p_transfer_id returning * into transfer;
  elsif p_outcome = 'failed' then
    -- Funds stay in payout clearing: the customer can retry or return them to the salary account.
    update public.beneficiary_transfers set status = 'failed', provider_status = p_provider_status,
      last_error = p_detail, updated_at = clock_timestamp()
      where id = p_transfer_id returning * into transfer;
  elsif p_outcome = 'reversed' then
    if transfer.status <> 'failed' then
      raise sqlstate 'PS022' using message = 'Only a failed transfer can be returned to the salary account.';
    end if;
    perform public.post_ledger_pair(transfer.user_id, gen_random_uuid(), 'transfer_reversal', 'salary',
      'payout_clearing', transfer.amount_minor, clock_timestamp());
    update public.beneficiary_transfers set status = 'reversed', updated_at = clock_timestamp(), settled_at = clock_timestamp()
      where id = p_transfer_id returning * into transfer;
  else
    raise sqlstate 'PS023' using message = 'Unknown transfer outcome.';
  end if;
  return to_jsonb(transfer);
end;
$$;

-- Balances now come from ledger legs.
create or replace function public.monnify_sandbox_wallet_balances(p_user_id uuid)
returns table (wallet_id uuid, balance_minor bigint)
language sql stable security invoker set search_path = ''
as $$
  select substr(account, 8)::uuid, sum(debit_minor - credit_minor)::bigint
    from public.ledger_entries
    where user_id = p_user_id and account like 'wallet:%'
    group by account
$$;

create or replace function public.review_monnify_sandbox_split(p_user_id uuid)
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
    where d.available_minor > 0 and not exists (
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

create or replace function public.monnify_sandbox_overview(p_user_id uuid)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'account', jsonb_build_object(
      'reference', a.account_reference, 'bankName', a.bank_name, 'accountLastFour', a.account_last_four
    ),
    'balanceMinor', public.sandbox_salary_balance(a.user_id),
    'activity', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', l.id, 'kind', l.kind, 'amountMinor', l.amount_minor,
        'beneficiaryName', l.beneficiary_name, 'walletName', l.wallet_name, 'createdAt', l.created_at,
        'source', l.source, 'status', l.status
      ) order by l.created_at desc, l.id desc), '[]'::jsonb)
      from (
        select m.id, m.kind, m.amount_minor, m.beneficiary_name, m.wallet_name, m.created_at, m.source,
          coalesce(t.status, 'successful') as status
        from public.monnify_sandbox_ledger m
          left join public.beneficiary_transfers t on t.id = m.id
        where m.user_id = a.user_id
        order by m.created_at desc, m.id desc limit 20
      ) l
    )
  )
  from public.monnify_sandbox_accounts a where a.user_id = p_user_id;
$$;

-- History rows carry the authoritative status: beneficiary rows follow their transfer.
drop function public.read_monnify_sandbox_insights(uuid);
drop function public.read_monnify_sandbox_activity(uuid, text, uuid, text, timestamptz, text, uuid, integer);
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
  select user_id, deposit_id, (result->>'executedAt')::timestamptz, 'split',
    null::uuid, 'Salary split', (result->>'allocatedMinor')::bigint, result,
    'successful', null, null, trigger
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
    select date_trunc('month', created_at at time zone 'Africa/Lagos') as month, account, transaction_kind,
      debit_minor, credit_minor
    from public.ledger_entries where user_id = p_user_id
  ), ledger_months as (
    select month,
      coalesce(sum(debit_minor) filter (where transaction_kind = 'salary_receipt' and account = 'salary'), 0) as deposited,
      coalesce(sum(debit_minor) filter (where transaction_kind = 'wallet_allocation'), 0) as wallet,
      coalesce(sum(debit_minor) filter (where transaction_kind = 'beneficiary_transfer'), 0)
        - coalesce(sum(debit_minor) filter (where transaction_kind = 'transfer_reversal'), 0) as beneficiary
    from legs group by 1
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
    'salaryBalanceMinor', public.sandbox_salary_balance(p_user_id),
    'depositedMinor', totals.deposited,
    'walletMinor', totals.wallet,
    'beneficiaryMinor', totals.beneficiary,
    'pendingPayoutMinor', public.ledger_balance(p_user_id, 'payout_clearing'),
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

-- A ledger self-check: every transaction balances and the derived salary balance is never negative.
create function public.ledger_integrity(p_user_id uuid)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'unbalancedTransactions', (
      select count(*) from (
        select transaction_id from public.ledger_entries where user_id = p_user_id
        group by transaction_id having sum(debit_minor) <> sum(credit_minor)
      ) u
    ),
    'totalDebitsMinor', coalesce((select sum(debit_minor) from public.ledger_entries where user_id = p_user_id), 0),
    'totalCreditsMinor', coalesce((select sum(credit_minor) from public.ledger_entries where user_id = p_user_id), 0),
    'balances', coalesce((
      select jsonb_object_agg(account, balance) from (
        select account, sum(debit_minor - credit_minor) as balance
        from public.ledger_entries where user_id = p_user_id group by account
      ) b
    ), '{}'::jsonb)
  )
$$;

revoke all on function public.post_ledger_pair(uuid, uuid, text, text, text, bigint, timestamptz),
  public.ledger_balance(uuid, text),
  public.settle_beneficiary_transfer(uuid, text, text, text),
  public.read_monnify_sandbox_activity(uuid, text, uuid, text, timestamptz, text, uuid, integer, text, timestamptz, timestamptz),
  public.read_monnify_sandbox_insights(uuid),
  public.ledger_integrity(uuid)
  from public, anon, authenticated;
grant execute on function public.ledger_balance(uuid, text),
  public.settle_beneficiary_transfer(uuid, text, text, text),
  public.read_monnify_sandbox_activity(uuid, text, uuid, text, timestamptz, text, uuid, integer, text, timestamptz, timestamptz),
  public.read_monnify_sandbox_insights(uuid),
  public.ledger_integrity(uuid)
  to service_role;
