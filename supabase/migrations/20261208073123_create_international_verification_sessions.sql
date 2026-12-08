create table public.international_verification_sessions (
  user_id uuid not null references public.customer_profiles (user_id) on delete cascade,
  country text not null check (country ~ '^[A-Z]{2}$' and country <> 'NG'),
  request_id uuid not null default gen_random_uuid(),
  session_id uuid unique,
  session_url text,
  primary key (user_id, country),
  check ((session_id is null) = (session_url is null))
);

alter table public.international_verification_sessions enable row level security;
revoke all on public.international_verification_sessions from public, anon, authenticated, service_role;
grant select, insert, update on public.international_verification_sessions to service_role;
