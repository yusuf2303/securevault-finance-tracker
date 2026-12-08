-- Phase 2: profiles (base and home currency), multi-currency transactions,
-- a shared exchange-rate cache, tighter budgets, and savings goals.

-- 1. Profiles --------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  base_currency text not null default 'MYR' check (base_currency ~ '^[A-Z]{3}$'),
  home_currency text check (home_currency ~ '^[A-Z]{3}$'),
  monthly_income numeric(12, 2) check (monthly_income >= 0),
  onboarded_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can view their own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "Users can create their own profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "Users can update their own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Every new sign-up gets a profile row
create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.create_profile_for_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

insert into public.profiles (id) select id from auth.users on conflict (id) do nothing;

-- 2. Exchange rates (shared, read-only for users) --------------------------

-- per_usd = how many units of `currency` one US dollar buys on rate_date
create table if not exists public.exchange_rates (
  rate_date date not null,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  per_usd numeric not null check (per_usd > 0),
  primary key (rate_date, currency)
);

alter table public.exchange_rates enable row level security;

create policy "Signed-in users can read exchange rates" on public.exchange_rates
  for select to authenticated using (true);
-- No insert/update/delete policies: only the fx-rates Edge Function
-- (service role) writes here.

-- Rate to convert 1 unit of from_currency into to_currency, using the latest
-- rates on or before on_date (or the earliest we have, for older dates).
create or replace function public.fx_rate(from_currency text, to_currency text, on_date date)
returns numeric
language sql
stable
set search_path = ''
as $$
  select case
    when from_currency = to_currency then 1::numeric
    else (
      select target.per_usd / source.per_usd
      from (
        select per_usd from public.exchange_rates
        where currency = to_currency
        order by (rate_date <= on_date) desc, abs(rate_date - on_date)
        limit 1
      ) target,
      (
        select per_usd from public.exchange_rates
        where currency = from_currency
        order by (rate_date <= on_date) desc, abs(rate_date - on_date)
        limit 1
      ) source
    )
  end
$$;

-- 3. Currency on transactions and recurring rules ---------------------------

alter table public.transactions
  add column if not exists currency text not null default 'MYR' check (currency ~ '^[A-Z]{3}$'),
  add column if not exists fx_rate numeric check (fx_rate > 0),
  add column if not exists amount_base numeric(14, 2);

alter table public.recurring_transactions
  add column if not exists currency text not null default 'MYR' check (currency ~ '^[A-Z]{3}$');

-- Existing rows are all MYR
update public.transactions set fx_rate = 1, amount_base = amount where amount_base is null;

-- Fills fx_rate and amount_base (amount in the user's base currency).
-- The rate is stored with the row, so old totals don't move when rates change.
-- An explicitly sent fx_rate is kept; setting fx_rate to null recalculates.
create or replace function public.set_transaction_base_amount()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  base text;
begin
  if new.fx_rate is null
     or (tg_op = 'UPDATE'
         and new.fx_rate is not distinct from old.fx_rate
         and (new.currency is distinct from old.currency
              or new.transaction_date is distinct from old.transaction_date)) then
    select coalesce(
      (select base_currency from public.profiles where id = new.user_id), 'MYR')
      into base;
    new.fx_rate := public.fx_rate(new.currency, base, new.transaction_date);
  end if;

  new.amount_base := case when new.fx_rate is null then null
                          else round(new.amount * new.fx_rate, 2) end;
  return new;
end;
$$;

drop trigger if exists transactions_base_amount on public.transactions;
create trigger transactions_base_amount
  before insert or update on public.transactions
  for each row execute function public.set_transaction_base_amount();

-- After the user changes base currency: recalculate all their rows
create or replace function public.recalculate_my_base_amounts()
returns integer
language sql
set search_path = ''
as $$
  with changed as (
    update public.transactions set fx_rate = null
    where user_id = (select auth.uid())
    returning 1
  )
  select count(*)::int from changed
$$;

revoke execute on function public.recalculate_my_base_amounts() from public, anon;
grant execute on function public.recalculate_my_base_amounts() to authenticated;

-- After new rates arrive: fill rows that had no rate yet (service role only)
create or replace function public.fill_missing_base_amounts()
returns integer
language sql
security definer
set search_path = ''
as $$
  with changed as (
    update public.transactions set fx_rate = null
    where amount_base is null
    returning 1
  )
  select count(*)::int from changed
$$;

revoke execute on function public.fill_missing_base_amounts() from public, anon, authenticated;
grant execute on function public.fill_missing_base_amounts() to service_role;

-- Recurring rules now copy their currency onto each transaction
create or replace function public.generate_recurring_transactions(
  only_user uuid default null,
  today date default (now() at time zone 'Asia/Kuala_Lumpur')::date
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  rule record;
  run_date date;
  created integer := 0;
begin
  for rule in
    select * from public.recurring_transactions
    where active
      and next_run_date <= today
      and (only_user is null or user_id = only_user)
    for update skip locked
  loop
    run_date := rule.next_run_date;

    while run_date <= today and (rule.end_date is null or run_date <= rule.end_date) loop
      insert into public.transactions
        (user_id, name, amount, currency, type, category, transaction_date, source, recurring_id)
      values
        (rule.user_id, rule.name, rule.amount, rule.currency, rule.type, rule.category, run_date,
         'recurring', rule.id)
      on conflict (recurring_id, transaction_date) do nothing;

      if found then
        created := created + 1;
      end if;

      run_date := public.next_recurring_date(rule.start_date, rule.frequency, run_date);
    end loop;

    update public.recurring_transactions
      set next_run_date = run_date,
          active = rule.end_date is null or run_date <= rule.end_date
      where id = rule.id;
  end loop;

  return created;
end;
$$;

revoke execute on function public.generate_recurring_transactions(uuid, date) from public, anon, authenticated;

-- 4. Budgets: one amount per category per month, in the base currency ------

delete from public.budgets where user_id is null;

alter table public.budgets
  alter column user_id set not null,
  alter column created_at type timestamptz using created_at at time zone 'UTC',
  alter column created_at set not null,
  drop constraint if exists budgets_user_id_fkey,
  add constraint budgets_user_id_fkey foreign key (user_id) references auth.users (id) on delete cascade,
  add constraint budgets_month_format check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  add constraint budgets_amount_positive check (amount > 0),
  add constraint budgets_user_category_month_key unique (user_id, category, month);

drop policy if exists "Users can view own budgets" on public.budgets;
drop policy if exists "Users can insert own budgets" on public.budgets;
drop policy if exists "Users can update own budgets" on public.budgets;
drop policy if exists "Users can delete own budgets" on public.budgets;

create policy "Users can view own budgets" on public.budgets
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can insert own budgets" on public.budgets
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update own budgets" on public.budgets
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete own budgets" on public.budgets
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 5. Savings goals ---------------------------------------------------------

create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(both from name)) between 1 and 60),
  target_amount numeric(12, 2) not null check (target_amount > 0),
  saved_amount numeric(12, 2) not null default 0 check (saved_amount >= 0),
  target_date date,
  created_at timestamptz not null default now()
);

create index if not exists savings_goals_user_idx on public.savings_goals (user_id);

alter table public.savings_goals enable row level security;

create policy "Users can view their own goals" on public.savings_goals
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can add their own goals" on public.savings_goals
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update their own goals" on public.savings_goals
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own goals" on public.savings_goals
  for delete to authenticated using ((select auth.uid()) = user_id);
