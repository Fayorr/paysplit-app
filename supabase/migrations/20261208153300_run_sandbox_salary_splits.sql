alter table public.monnify_sandbox_ledger
  drop constraint monnify_sandbox_ledger_kind_check,
  drop constraint monnify_sandbox_ledger_check,
  add column wallet_id uuid,
  add column wallet_name text,
  add constraint sandbox_ledger_destination_check check (
    (kind = 'simulated_deposit' and num_nonnulls(beneficiary_id, beneficiary_name, wallet_id, wallet_name) = 0)
    or (kind = 'simulated_disbursement' and beneficiary_id is not null and beneficiary_name is not null
      and wallet_id is null and wallet_name is null)
    or (kind = 'simulated_wallet_allocation' and wallet_id is not null and wallet_name is not null
      and beneficiary_id is null and beneficiary_name is null)
  );

alter table public.monnify_sandbox_ledger alter column created_at set default clock_timestamp();
grant select (id, user_id, name) on public.wallets to service_role;

create table public.monnify_sandbox_split_runs (
  user_id uuid not null,
  deposit_id uuid not null,
  review_token text not null,
  result jsonb not null,
  primary key (user_id, deposit_id),
  foreign key (user_id, deposit_id) references public.monnify_sandbox_ledger (user_id, id) on delete cascade
);

alter table public.monnify_sandbox_split_runs enable row level security;
revoke all on public.monnify_sandbox_split_runs from public, anon, authenticated, service_role;
grant select, insert on public.monnify_sandbox_split_runs to service_role;

-- Wallet allocations are internal ledger movements. Wallet pages only read their owner's credits.
create index monnify_sandbox_wallet_credit_idx on public.monnify_sandbox_ledger (user_id, wallet_id)
  where kind = 'simulated_wallet_allocation';

create function public.monnify_sandbox_wallet_balances(p_user_id uuid)
returns table (wallet_id uuid, balance_minor bigint)
language sql stable security invoker set search_path = ''
as $$
  select wallet_id, sum(amount_minor)::bigint
    from public.monnify_sandbox_ledger
    where user_id = p_user_id and kind = 'simulated_wallet_allocation'
    group by wallet_id
$$;

create function public.review_monnify_sandbox_split(p_user_id uuid)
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
    select coalesce(sum(case kind when 'simulated_deposit' then amount_minor else -amount_minor end), 0) as amount
    from public.monnify_sandbox_ledger where user_id = p_user_id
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

create function public.confirm_monnify_sandbox_split(p_user_id uuid, p_deposit_id uuid, p_review_token text)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  prior public.monnify_sandbox_split_runs;
  review jsonb;
  result jsonb;
begin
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

  review := public.review_monnify_sandbox_split(p_user_id);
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
    'movementIds', jsonb_object_agg(
      (case kind when 'simulated_wallet_allocation' then 'wallet' else 'beneficiary' end)
        || ':' || coalesce(wallet_id, beneficiary_id)::text,
      id
    )
  ) into result from movements;
  insert into public.monnify_sandbox_split_runs (user_id, deposit_id, review_token, result)
    values (p_user_id, p_deposit_id, p_review_token, result);
  return result;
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
    'balanceMinor', (
      select coalesce(sum(case l.kind when 'simulated_deposit' then l.amount_minor else -l.amount_minor end), 0)
        from public.monnify_sandbox_ledger l where l.user_id = a.user_id
    ),
    'activity', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', l.id, 'kind', l.kind, 'amountMinor', l.amount_minor,
        'beneficiaryName', l.beneficiary_name, 'walletName', l.wallet_name, 'createdAt', l.created_at
      ) order by l.created_at desc, l.id desc), '[]'::jsonb)
      from (
        select id, kind, amount_minor, beneficiary_name, wallet_name, created_at
        from public.monnify_sandbox_ledger where user_id = a.user_id
        order by created_at desc, id desc limit 20
      ) l
    )
  )
  from public.monnify_sandbox_accounts a where a.user_id = p_user_id;
$$;

revoke all on function public.monnify_sandbox_wallet_balances(uuid), public.review_monnify_sandbox_split(uuid),
  public.confirm_monnify_sandbox_split(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.monnify_sandbox_wallet_balances(uuid), public.review_monnify_sandbox_split(uuid),
  public.confirm_monnify_sandbox_split(uuid, uuid, text) to service_role;
