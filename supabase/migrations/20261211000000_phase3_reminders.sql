-- Phase 3: optional daily or weekly reminder notifications (Web Push).

-- 1. Reminder settings on each profile -------------------------------------

alter table public.profiles
  add column if not exists reminder_frequency text not null default 'off'
    check (reminder_frequency in ('off', 'daily', 'weekly')),
  add column if not exists reminder_hour smallint not null default 20
    check (reminder_hour between 0 and 23),
  add column if not exists timezone text not null default 'Asia/Kuala_Lumpur'
    check (char_length(timezone) between 1 and 64),
  add column if not exists last_reminded_at timestamptz;

-- 2. Browser push subscriptions (one per device) ---------------------------

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null check (endpoint like 'https://%'),
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

alter table public.push_subscriptions enable row level security;

create policy "Users can view their own devices" on public.push_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can add their own devices" on public.push_subscriptions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can remove their own devices" on public.push_subscriptions
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 3. Hourly job that asks the send-reminders Edge Function to run ---------
-- The function checks each user's own hour and time zone. The shared secret
-- lives in Supabase Vault (created separately, never committed).

create extension if not exists pg_net;

select cron.schedule(
  'send-reminders',
  '0 * * * *',
  $$
  select net.http_post(
    url := 'https://qmrkrymzlmkwsgkvrhxd.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets
                        where name = 'reminder_cron_secret')
    ),
    body := '{}'::jsonb
  )
  $$
);
