alter table public.split_rules
  drop constraint wallet_split_rules_status_check,
  add constraint split_rules_status_check check (status in ('draft', 'active', 'paused'));

alter policy "Update own Wallet split rule drafts" on public.split_rules
  rename to "Update own split rule settings";

alter policy "Update own split rule settings" on public.split_rules
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy "Remove own split rule drafts" on public.split_rules
  rename to "Remove own split rules";

alter policy "Remove own split rules" on public.split_rules
  using ((select auth.uid()) = user_id);

-- The Express API checks sandbox eligibility before activating a rule.
-- Authenticated clients can edit settings but cannot write the status column.
grant select on public.split_rules to service_role;
grant update (status) on public.split_rules to service_role;
