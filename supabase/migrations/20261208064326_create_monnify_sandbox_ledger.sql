create table public.monnify_sandbox_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  account_reference text not null unique check (account_reference ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$'),
  bank_name text not null check (char_length(bank_name) between 1 and 160),
  account_last_four text not null check (account_last_four ~ '^[0-9]{4}$')
);

create table public.monnify_sandbox_ledger (
  user_id uuid not null references public.monnify_sandbox_accounts (user_id) on delete cascade,
  id uuid not null,
  kind text not null check (kind in ('simulated_deposit', 'simulated_disbursement')),
  amount_minor bigint not null check (amount_minor between 1 and 1000000000),
  beneficiary_id uuid,
  beneficiary_name text,
  created_at timestamptz not null default now(),
  primary key (user_id, id),
  check (
    (kind = 'simulated_deposit' and beneficiary_id is null and beneficiary_name is null)
    or (kind = 'simulated_disbursement' and beneficiary_id is not null and beneficiary_name is not null)
  )
);

create index monnify_sandbox_ledger_activity_idx
  on public.monnify_sandbox_ledger (user_id, created_at desc, id desc);

alter table public.monnify_sandbox_accounts enable row level security;
alter table public.monnify_sandbox_ledger enable row level security;
revoke all on public.monnify_sandbox_accounts, public.monnify_sandbox_ledger
  from public, anon, authenticated, service_role;
grant select, insert on public.monnify_sandbox_accounts, public.monnify_sandbox_ledger to service_role;
-- The ledger function locks the account row to serialize balance checks and posting.
grant update (user_id) on public.monnify_sandbox_accounts to service_role;

create function public.post_monnify_sandbox_entry(
  p_user_id uuid, p_id uuid, p_amount_minor bigint, p_beneficiary_id uuid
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

  select coalesce(sum(case kind when 'simulated_deposit' then amount_minor else -amount_minor end), 0)
    into current_balance from public.monnify_sandbox_ledger where user_id = p_user_id;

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
    (user_id, id, kind, amount_minor, beneficiary_id, beneficiary_name)
  values (p_user_id, p_id, entry_kind, p_amount_minor, p_beneficiary_id, destination_name);
end;
$$;

create function public.monnify_sandbox_overview(p_user_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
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
        'beneficiaryName', l.beneficiary_name, 'createdAt', l.created_at
      ) order by l.created_at desc, l.id desc), '[]'::jsonb)
      from (
        select id, kind, amount_minor, beneficiary_name, created_at
        from public.monnify_sandbox_ledger where user_id = a.user_id
        order by created_at desc, id desc limit 20
      ) l
    )
  )
  from public.monnify_sandbox_accounts a where a.user_id = p_user_id;
$$;

revoke all on function public.post_monnify_sandbox_entry(uuid, uuid, bigint, uuid),
  public.monnify_sandbox_overview(uuid) from public, anon, authenticated;
grant execute on function public.post_monnify_sandbox_entry(uuid, uuid, bigint, uuid),
  public.monnify_sandbox_overview(uuid) to service_role;
