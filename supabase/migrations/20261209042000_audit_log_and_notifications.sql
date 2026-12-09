-- FR-26 / FR-33: sensitive operations are auditable. Rows are append-only for the API.
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  user_id uuid,
  action text not null check (action ~ '^[a-z_]+(\.[a-z_]+)+$'),
  target_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp()
);

create index audit_log_user_idx on public.audit_log (user_id, created_at desc);
create index audit_log_created_idx on public.audit_log (created_at desc);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from public, anon, authenticated, service_role;
grant select, insert on public.audit_log to service_role;

-- FR-24: optional notification preferences. Security and failed-transfer notices are mandatory.
create table public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  salary_received boolean not null default true,
  disbursement_receipts boolean not null default true,
  monthly_summary boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;
revoke all on public.notification_preferences from public, anon, authenticated, service_role;
grant select, insert, update on public.notification_preferences to service_role;

-- Every transactional email is recorded once per event, so duplicate events never send twice.
create table public.notification_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in (
    'salary_received', 'disbursement_receipt', 'transfer_failed', 'split_summary', 'verification_result', 'monthly_summary'
  )),
  dedupe_key text not null unique,
  recipient text not null,
  subject text not null,
  status text not null default 'queued' check (status in ('queued', 'sent', 'skipped', 'failed')),
  detail text,
  created_at timestamptz not null default clock_timestamp(),
  sent_at timestamptz
);

create index notification_outbox_user_idx on public.notification_outbox (user_id, created_at desc);
alter table public.notification_outbox enable row level security;
revoke all on public.notification_outbox from public, anon, authenticated, service_role;
grant select, insert, update (status, detail, sent_at) on public.notification_outbox to service_role;
