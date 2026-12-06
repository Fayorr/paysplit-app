alter table public.wallets add constraint wallets_owner_id_unique unique (user_id, id);

create table public.wallet_split_rules (
  wallet_id uuid primary key,
  user_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  priority smallint not null check (priority between 1 and 10),
  allocation_method text not null,
  allocation_value bigint not null,
  status text not null default 'draft' check (status = 'draft'),
  created_at timestamptz not null default now(),
  foreign key (user_id, wallet_id) references public.wallets (user_id, id) on delete cascade,
  check (
    (allocation_method = 'fixed' and allocation_value between 1 and 9007199254740991)
    or (allocation_method = 'percentage' and allocation_value between 1 and 10000)
  )
);

create index wallet_split_rules_owner_priority_idx
on public.wallet_split_rules (user_id, priority, created_at, wallet_id);

alter table public.wallet_split_rules enable row level security;
revoke all on table public.wallet_split_rules from public, anon, authenticated;
grant select on table public.wallet_split_rules to authenticated;
grant insert (wallet_id, user_id, name, priority, allocation_method, allocation_value)
  on table public.wallet_split_rules to authenticated;
grant update (name, priority, allocation_method, allocation_value)
  on table public.wallet_split_rules to authenticated;

create policy "Read own Wallet split rules"
on public.wallet_split_rules for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Create own Wallet split rule drafts"
on public.wallet_split_rules for insert to authenticated
with check ((select auth.uid()) = user_id and status = 'draft');

create policy "Update own Wallet split rule drafts"
on public.wallet_split_rules for update to authenticated
using ((select auth.uid()) = user_id and status = 'draft')
with check ((select auth.uid()) = user_id and status = 'draft');
