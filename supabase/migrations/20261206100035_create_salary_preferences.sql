create table public.salary_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  expected_payday smallint not null check (expected_payday between 1 and 31)
);

alter table public.salary_preferences enable row level security;

revoke all on table public.salary_preferences from public, anon, authenticated;
grant select, insert, update on table public.salary_preferences to authenticated;

create policy "Read own salary preferences"
on public.salary_preferences for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Create own salary preferences"
on public.salary_preferences for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy "Update own salary preferences"
on public.salary_preferences for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
