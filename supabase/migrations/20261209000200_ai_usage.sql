-- Per-user daily limits for the free Gemini quota (shared by all users of the
-- Google project). Users can read their own counts; only Edge Functions,
-- running with the service role, can add to them.

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  feature text not null check (feature in ('receipt', 'chat')),
  count integer not null default 0 check (count >= 0),
  primary key (user_id, day, feature)
);

alter table public.ai_usage enable row level security;

create policy "Users can view their own AI usage" on public.ai_usage
  for select to authenticated using ((select auth.uid()) = user_id);

-- Adds one use if the user is still under today's limit (Malaysia time).
-- Returns how many uses are left after this one, or -1 if the limit was hit.
create or replace function public.consume_ai_quota(p_user uuid, p_feature text, p_limit integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  used integer;
begin
  insert into public.ai_usage as usage (user_id, day, feature, count)
  values (p_user, today, p_feature, 1)
  on conflict (user_id, day, feature)
    do update set count = usage.count + 1
    where usage.count < p_limit
  returning count into used;

  if used is null then
    return -1;
  end if;
  return p_limit - used;
end;
$$;

-- Gives back a use when the AI call itself failed (not the user's fault).
create or replace function public.refund_ai_quota(p_user uuid, p_feature text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.ai_usage
    set count = greatest(count - 1, 0)
    where user_id = p_user
      and feature = p_feature
      and day = (now() at time zone 'Asia/Kuala_Lumpur')::date
$$;

revoke execute on function public.consume_ai_quota(uuid, text, integer) from public, anon, authenticated;
revoke execute on function public.refund_ai_quota(uuid, text) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(uuid, text, integer) to service_role;
grant execute on function public.refund_ai_quota(uuid, text) to service_role;
