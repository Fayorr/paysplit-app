create table public.nigeria_sandbox_verification_progress (
  user_id uuid not null references public.customer_profiles (user_id) on delete cascade,
  provider text not null check (provider in ('prembly', 'dojah')),
  stage text not null check (stage in ('liveness', 'complete')),
  primary key (user_id, provider)
);

alter table public.nigeria_sandbox_verification_progress enable row level security;
revoke all on public.nigeria_sandbox_verification_progress from public, anon, authenticated, service_role;
grant select, insert, update on public.nigeria_sandbox_verification_progress to service_role;
