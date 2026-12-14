-- Phase 1: recurring transactions, plus columns that record where each
-- transaction came from (manual, recurring rule, CSV import, receipt scan).

-- 1. Recurring rules -------------------------------------------------------

create table if not exists public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(both from name)) between 1 and 80),
  amount numeric(12, 2) not null check (amount > 0),
  type text not null check (type in ('income', 'expense')),
  category text not null default 'Other',
  frequency text not null check (frequency in ('weekly', 'monthly', 'yearly')),
  start_date date not null,
  next_run_date date not null,
  end_date date check (end_date is null or end_date >= start_date),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists recurring_transactions_user_idx
  on public.recurring_transactions (user_id);
create index if not exists recurring_transactions_due_idx
  on public.recurring_transactions (next_run_date) where active;

alter table public.recurring_transactions enable row level security;

create policy "Users can view their own recurring rules" on public.recurring_transactions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can add their own recurring rules" on public.recurring_transactions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update their own recurring rules" on public.recurring_transactions
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own recurring rules" on public.recurring_transactions
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 2. Where each transaction came from --------------------------------------

alter table public.transactions
  add column if not exists source text not null default 'manual'
    check (source in ('manual', 'recurring', 'import', 'receipt')),
  add column if not exists recurring_id uuid
    references public.recurring_transactions (id) on delete set null,
  add column if not exists merchant text check (char_length(merchant) <= 120),
  add column if not exists import_hash text,
  add column if not exists receipt_path text;

-- A CSV row can only be imported once per user (nulls never collide).
create unique index if not exists transactions_user_import_hash_key
  on public.transactions (user_id, import_hash);

-- A recurring rule creates at most one transaction per date.
create unique index if not exists transactions_recurring_date_key
  on public.transactions (recurring_id, transaction_date);

-- 3. Creating due transactions ---------------------------------------------

-- The next date after `from_date` for a rule that started on `start`.
-- Monthly and yearly dates stay anchored to the start day, so a rule that
-- starts on the 31st runs on the last day of shorter months.
create or replace function public.next_recurring_date(start date, frequency text, from_date date)
returns date
language sql
immutable
set search_path = ''
as $$
  select case frequency
    when 'weekly' then from_date + 7
    when 'monthly' then (start + make_interval(months =>
      ((extract(year from from_date) - extract(year from start)) * 12
        + extract(month from from_date) - extract(month from start))::int + 1))::date
    when 'yearly' then (start + make_interval(years =>
      (extract(year from from_date) - extract(year from start))::int + 1))::date
  end
$$;

-- Creates every transaction that is due up to `today`, for one user or all.
-- Runs as the table owner so the daily job can see every rule. It only copies
-- each rule into a transaction with that rule's own user_id.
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
        (user_id, name, amount, type, category, transaction_date, source, recurring_id)
      values
        (rule.user_id, rule.name, rule.amount, rule.type, rule.category, run_date, 'recurring', rule.id)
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

-- What the app calls right after saving a rule, so a rule starting today
-- shows up at once. Only ever touches the caller's own rules.
create or replace function public.run_my_recurring_transactions()
returns integer
language sql
security definer
set search_path = ''
as $$
  select public.generate_recurring_transactions((select auth.uid()))
  where (select auth.uid()) is not null
$$;

revoke execute on function public.run_my_recurring_transactions() from public, anon;
grant execute on function public.run_my_recurring_transactions() to authenticated;

-- Daily at 00:05 Malaysia time (16:05 UTC).
create extension if not exists pg_cron;

select cron.schedule(
  'generate-recurring-transactions',
  '5 16 * * *',
  $$select public.generate_recurring_transactions()$$
);
