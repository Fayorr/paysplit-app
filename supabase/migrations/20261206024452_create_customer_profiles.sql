create table public.customer_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  country text not null check (country = 'NG'),
  phone_number text not null check (phone_number ~ '^[+]234[789][0-9]{9}$')
);

alter table public.customer_profiles enable row level security;

revoke all on table public.customer_profiles from public, anon, authenticated;
grant select, insert, update on table public.customer_profiles to authenticated;

create policy "Read own customer profile"
on public.customer_profiles for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Create own customer profile"
on public.customer_profiles for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy "Update own customer profile"
on public.customer_profiles for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
