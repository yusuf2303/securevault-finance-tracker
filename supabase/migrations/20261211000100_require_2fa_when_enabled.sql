-- Phase 3: when a user has turned on two-factor login, their data can only be
-- read or changed by a session that passed the code step (aal2). Users without
-- 2FA are unaffected. These are "restrictive" policies: they add a condition
-- on top of the existing per-user policies and never grant extra access.

create or replace function public.session_meets_mfa()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors
      where user_id = (select auth.uid()) and status = 'verified'
    )
$$;

revoke execute on function public.session_meets_mfa() from public, anon;
grant execute on function public.session_meets_mfa() to authenticated;

create policy "Require 2FA when enabled" on public.transactions
  as restrictive for all to authenticated
  using ((select public.session_meets_mfa())) with check ((select public.session_meets_mfa()));
create policy "Require 2FA when enabled" on public.recurring_transactions
  as restrictive for all to authenticated
  using ((select public.session_meets_mfa())) with check ((select public.session_meets_mfa()));
create policy "Require 2FA when enabled" on public.budgets
  as restrictive for all to authenticated
  using ((select public.session_meets_mfa())) with check ((select public.session_meets_mfa()));
create policy "Require 2FA when enabled" on public.savings_goals
  as restrictive for all to authenticated
  using ((select public.session_meets_mfa())) with check ((select public.session_meets_mfa()));
create policy "Require 2FA when enabled" on public.profiles
  as restrictive for all to authenticated
  using ((select public.session_meets_mfa())) with check ((select public.session_meets_mfa()));
create policy "Require 2FA when enabled" on public.push_subscriptions
  as restrictive for all to authenticated
  using ((select public.session_meets_mfa())) with check ((select public.session_meets_mfa()));
create policy "Require 2FA when enabled" on public.ai_usage
  as restrictive for all to authenticated
  using ((select public.session_meets_mfa())) with check ((select public.session_meets_mfa()));
