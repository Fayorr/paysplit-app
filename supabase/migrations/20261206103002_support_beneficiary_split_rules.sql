alter table public.beneficiaries
  add column is_current boolean generated always as (archived_at is null) stored,
  add constraint beneficiaries_current_owner_unique unique (user_id, id, is_current);

alter table public.wallet_split_rules rename to split_rules;

alter table public.split_rules
  drop constraint wallet_split_rules_pkey,
  alter column wallet_id drop not null,
  add column id uuid primary key default gen_random_uuid(),
  add column beneficiary_id uuid,
  add column beneficiary_is_current boolean not null default true check (beneficiary_is_current),
  add constraint split_rules_wallet_unique unique (wallet_id),
  add constraint split_rules_beneficiary_unique unique (beneficiary_id),
  add constraint split_rules_one_destination check (num_nonnulls(wallet_id, beneficiary_id) = 1),
  add constraint split_rules_current_beneficiary_fkey
    foreign key (user_id, beneficiary_id, beneficiary_is_current)
    references public.beneficiaries (user_id, id, is_current);

alter index public.wallet_split_rules_owner_priority_idx rename to split_rules_owner_priority_idx;

grant insert (beneficiary_id) on public.split_rules to authenticated;
grant delete on public.split_rules to authenticated;

create policy "Remove own split rule drafts"
on public.split_rules for delete to authenticated
using ((select auth.uid()) = user_id and status = 'draft');
