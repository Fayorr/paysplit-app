-- An admin "Pay Salary" is a payroll run of its own, so it gets its own pay cycle and its
-- automatic split runs straight away, even when the same Lagos month was already split.
-- Employer payments through Monnify keep one automatic split per calendar month (FR-18, FR-28).
-- A deposit is still split at most once: split runs stay unique per (user_id, deposit_id), and
-- (user_id, pay_cycle) stays unique for automatic runs.

create or replace function public.confirm_monnify_sandbox_split(
  p_user_id uuid, p_deposit_id uuid, p_review_token text, p_trigger text default 'manual'
)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  prior public.monnify_sandbox_split_runs;
  review jsonb;
  result jsonb;
  cycle text;
begin
  if p_trigger not in ('manual', 'automatic') then
    raise sqlstate 'PS010' using message = 'Unknown split trigger.';
  end if;

  -- Deposits, direct disbursements, and split executions all serialize against this account row.
  perform 1 from public.monnify_sandbox_accounts where user_id = p_user_id for update;
  if not found then
    raise sqlstate 'PS002' using message = 'No linked sandbox account.';
  end if;

  select * into prior from public.monnify_sandbox_split_runs
    where (user_id, deposit_id) = (p_user_id, p_deposit_id);
  if found then
    if prior.review_token is distinct from p_review_token then
      raise sqlstate 'PS009' using message = 'This deposit has already been split.';
    end if;
    return prior.result;
  end if;

  if p_trigger = 'automatic' then
    select case when source = 'admin_test' then 'admin:' || id::text
        else to_char(created_at at time zone 'Africa/Lagos', 'YYYY-MM') end into cycle
      from public.monnify_sandbox_ledger where (user_id, id) = (p_user_id, p_deposit_id);
    if exists (
      select 1 from public.monnify_sandbox_split_runs
      where user_id = p_user_id and trigger = 'automatic' and pay_cycle = cycle
    ) then
      raise sqlstate 'PS012' using message = 'This pay cycle has already been split automatically.';
    end if;
  end if;

  review := public.review_monnify_sandbox_split(p_user_id, p_deposit_id);
  if (review->>'depositId')::uuid is distinct from p_deposit_id
    or (review->>'reviewToken') is distinct from p_review_token then
    raise sqlstate 'PS010' using message = 'The review has changed.';
  end if;
  if (review->>'allocatedMinor')::bigint = 0 then
    raise sqlstate 'PS011' using message = 'No allocations can be funded.';
  end if;

  with movements as (
    insert into public.monnify_sandbox_ledger
      (user_id, id, kind, amount_minor, beneficiary_id, beneficiary_name, wallet_id, wallet_name)
      select p_user_id, gen_random_uuid(),
        case when to_wallet then 'simulated_wallet_allocation' else 'simulated_disbursement' end,
        (item->>'allocatedMinor')::bigint,
        case when not to_wallet then destination_id end,
        case when not to_wallet then item->>'destinationName' end,
        case when to_wallet then destination_id end,
        case when to_wallet then item->>'destinationName' end
      from jsonb_array_elements(review->'allocations') as allocations(item)
        cross join lateral (
          select item->'destination'->>'kind' = 'wallet' as to_wallet,
            (item->'destination'->>'id')::uuid as destination_id
        ) d
      where item->>'outcome' = 'planned'
    returning id, kind, wallet_id, beneficiary_id
  )
  select (review - 'reviewToken') || jsonb_build_object(
    'executedAt', now(),
    'trigger', p_trigger,
    'movementIds', jsonb_object_agg(
      (case kind when 'simulated_wallet_allocation' then 'wallet' else 'beneficiary' end)
        || ':' || coalesce(wallet_id, beneficiary_id)::text,
      id
    )
  ) into result from movements;
  insert into public.monnify_sandbox_split_runs (user_id, deposit_id, review_token, result, trigger, pay_cycle)
    values (p_user_id, p_deposit_id, p_review_token, result, p_trigger, cycle);
  return result;
end;
$$;

