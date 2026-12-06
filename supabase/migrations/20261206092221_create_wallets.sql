create table public.wallets (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  category text not null
    check (category in ('Savings', 'Emergency', 'Rent', 'Bills', 'Education', 'Travel', 'Investment', 'Other')),
  accent text not null check (accent in ('Green', 'Orange', 'Purple', 'Blue')),
  description text check (char_length(description) <= 500),
  target_amount_minor bigint check (target_amount_minor between 1 and 9007199254740991),
  created_at timestamptz not null default now()
);

create index wallets_owner_created_idx on public.wallets (user_id, created_at desc, id);

alter table public.wallets enable row level security;
revoke all on table public.wallets from public, anon, authenticated;
grant select on table public.wallets to authenticated;
grant insert (id, user_id, name, category, accent, description, target_amount_minor)
  on table public.wallets to authenticated;
grant update (name, category, accent, description, target_amount_minor)
  on table public.wallets to authenticated;

create policy "Read own wallets"
on public.wallets for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Create own wallets"
on public.wallets for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy "Update own wallets"
on public.wallets for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
