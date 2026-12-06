create table public.beneficiaries (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  category text not null check (category in ('Family', 'Personal', 'Rent', 'Utilities', 'Education', 'Bills', 'Other')),
  bank_code text not null check (bank_code ~ '^[0-9]{2,12}$'),
  bank_name text not null check (char_length(btrim(bank_name)) between 1 and 160),
  account_number text not null check (account_number ~ '^[0-9]{10}$'),
  account_last_four text generated always as (right(account_number, 4)) stored,
  account_name text not null check (char_length(btrim(account_name)) between 1 and 160),
  narration text check (char_length(narration) <= 100),
  created_at timestamptz not null default now(),
  archived_at timestamptz
);

create index beneficiaries_user_id_idx on public.beneficiaries (user_id);

alter table public.beneficiaries enable row level security;

revoke all on table public.beneficiaries from public, anon, authenticated;
grant select (
  id, user_id, name, category, bank_code, bank_name, account_last_four, account_name, narration, created_at, archived_at
) on public.beneficiaries to authenticated;
grant select, insert, update on public.beneficiaries to service_role;

create policy "Read own current beneficiaries"
on public.beneficiaries for select to authenticated
using ((select auth.uid()) = user_id and archived_at is null);
