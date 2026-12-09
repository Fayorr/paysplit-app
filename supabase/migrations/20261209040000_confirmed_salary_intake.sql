-- A confirmed salary payment (a verified Monnify notification or an admin test pay-in) is the only
-- thing that credits the salary account and starts an automatic split (PRD FR-07, FR-08, FR-18, FR-32).

alter table public.monnify_sandbox_ledger
  add column source text,
  add column provider_reference text check (char_length(provider_reference) <= 128);

-- Every deposit recorded before this change came from the admin console or the payday fixture.
update public.monnify_sandbox_ledger set source = 'admin_test' where kind = 'simulated_deposit';

alter table public.monnify_sandbox_ledger
  add constraint sandbox_ledger_source_check check (
    (kind = 'simulated_deposit' and source in ('monnify', 'admin_test'))
    or (kind <> 'simulated_deposit' and source is null)
  );

-- One provider payment can credit one deposit only, whatever retries or duplicate notifications arrive.
create unique index monnify_sandbox_ledger_provider_reference_idx
  on public.monnify_sandbox_ledger (provider_reference) where provider_reference is not null;

alter table public.monnify_sandbox_split_runs
  add column trigger text not null default 'manual' check (trigger in ('manual', 'automatic'));

drop function public.post_monnify_sandbox_entry(uuid, uuid, bigint, uuid);

create function public.post_monnify_sandbox_entry(
  p_user_id uuid, p_id uuid, p_amount_minor bigint, p_beneficiary_id uuid,
  p_source text default 'admin_test', p_provider_reference text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  existing public.monnify_sandbox_ledger;
  destination_name text;
  current_balance numeric;
  entry_kind text := case when p_beneficiary_id is null then 'simulated_deposit' else 'simulated_disbursement' end;
begin
  if p_amount_minor is null or p_amount_minor < 1 or p_amount_minor > 1000000000 then
    raise sqlstate 'PS001' using message = 'Invalid sandbox amount.';
  end if;
  if p_beneficiary_id is null and p_source not in ('monnify', 'admin_test') then
    raise sqlstate 'PS001' using message = 'Invalid salary source.';
  end if;

  perform 1 from public.monnify_sandbox_accounts where user_id = p_user_id for update;
  if not found then
    raise sqlstate 'PS002' using message = 'No linked sandbox account.';
  end if;

  select * into existing from public.monnify_sandbox_ledger
    where (user_id, id) = (p_user_id, p_id);
  if found then
    if existing.amount_minor <> p_amount_minor or existing.beneficiary_id is distinct from p_beneficiary_id then
      raise sqlstate 'PS003' using message = 'Sandbox reference already used for a different movement.';
    end if;
    return;
  end if;

  current_balance := public.sandbox_salary_balance(p_user_id);

  if p_beneficiary_id is not null then
    select name into destination_name from public.beneficiaries
      where id = p_beneficiary_id and user_id = p_user_id and archived_at is null;
    if not found then
      raise sqlstate 'PS004' using message = 'Beneficiary not found.';
    end if;
    if current_balance < p_amount_minor then
      raise sqlstate 'PS005' using message = 'Insufficient sandbox balance.';
    end if;
  elsif current_balance + p_amount_minor > 1000000000 then
    raise sqlstate 'PS006' using message = 'Sandbox balance limit exceeded.';
  end if;

  insert into public.monnify_sandbox_ledger
    (user_id, id, kind, amount_minor, beneficiary_id, beneficiary_name, source, provider_reference)
  values (p_user_id, p_id, entry_kind, p_amount_minor, p_beneficiary_id, destination_name,
    case when p_beneficiary_id is null then p_source end,
    case when p_beneficiary_id is null then p_provider_reference end);
end;
$$;

-- Movement-based balance. The double-entry migration that follows replaces it with a ledger-derived one.
create or replace function public.sandbox_salary_balance(p_user_id uuid)
returns bigint
language sql stable security invoker set search_path = ''
as $$
  select coalesce(sum(case kind when 'simulated_deposit' then amount_minor else -amount_minor end), 0)::bigint
    from public.monnify_sandbox_ledger where user_id = p_user_id
$$;

drop function public.confirm_monnify_sandbox_split(uuid, uuid, text);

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
    'trigger', p_trigger,
    'movementIds', jsonb_object_agg(
      (case kind when 'simulated_wallet_allocation' then 'wallet' else 'beneficiary' end)
        || ':' || coalesce(wallet_id, beneficiary_id)::text,
      id
    )
  ) into result from movements;
  insert into public.monnify_sandbox_split_runs (user_id, deposit_id, review_token, result, trigger)
    values (p_user_id, p_deposit_id, p_review_token, result, p_trigger);
  return result;
end;
$$;

-- FR-32: each admin test pay-in is recorded with the admin, amount, time, reference and split result.
create table public.admin_pay_ins (
  deposit_id uuid primary key,
  user_id uuid not null references public.monnify_sandbox_accounts (user_id) on delete cascade,
  admin_id uuid not null,
  amount_minor bigint not null check (amount_minor > 0),
  provider_reference text not null unique,
  status text not null check (status in ('confirmed', 'split', 'no_split', 'failed')),
  split_result jsonb,
  detail text,
  created_at timestamptz not null default now(),
  foreign key (user_id, deposit_id) references public.monnify_sandbox_ledger (user_id, id) on delete cascade
);

create index admin_pay_ins_created_idx on public.admin_pay_ins (created_at desc);
alter table public.admin_pay_ins enable row level security;
revoke all on public.admin_pay_ins from public, anon, authenticated, service_role;
grant select, insert, update (status, split_result, detail) on public.admin_pay_ins to service_role;

revoke all on function public.post_monnify_sandbox_entry(uuid, uuid, bigint, uuid, text, text),
  public.sandbox_salary_balance(uuid),
  public.confirm_monnify_sandbox_split(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.post_monnify_sandbox_entry(uuid, uuid, bigint, uuid, text, text),
  public.sandbox_salary_balance(uuid),
  public.confirm_monnify_sandbox_split(uuid, uuid, text, text) to service_role;
