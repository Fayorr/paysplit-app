create table public.monnify_sandbox_collections (
  transaction_reference text primary key,
  payment_reference text not null,
  kind text not null check (kind in ('reserved_account', 'card_checkout')),
  account_reference text,
  amount_paid_minor bigint not null check (amount_paid_minor > 0),
  settlement_minor bigint check (settlement_minor >= 0),
  verified_at timestamptz not null default now(),
  check ((kind = 'reserved_account') = (account_reference is not null))
);

alter table public.monnify_sandbox_collections enable row level security;

revoke all on table public.monnify_sandbox_collections from public, anon, authenticated, service_role;
grant select, insert on table public.monnify_sandbox_collections to service_role;
