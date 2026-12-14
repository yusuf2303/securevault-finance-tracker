-- Savings streaks: a Duolingo-style daily habit on top of savings goals.
-- Users can only READ their streak, XP, badges and actions. Every write goes
-- through public.complete_daily_action(), so XP and streaks can't be edited
-- from the browser.

-- 1. One row per save into a goal -------------------------------------------

create table if not exists public.savings_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid references public.savings_goals (id) on delete set null,
  amount numeric(12, 2) not null check (amount > 0),
  entry_date date not null,
  challenge_id text check (char_length(challenge_id) <= 40),
  created_at timestamptz not null default now()
);

create index if not exists savings_entries_user_date_idx on public.savings_entries (user_id, entry_date);
create index if not exists savings_entries_goal_idx on public.savings_entries (goal_id);

-- 2. Which daily actions a user did on which day (XP is paid once per kind/day)

create table if not exists public.daily_actions (
  user_id uuid not null references auth.users (id) on delete cascade,
  action_date date not null,
  kind text not null check (kind in ('save', 'challenge', 'quiz')),
  created_at timestamptz not null default now(),
  primary key (user_id, action_date, kind)
);

-- 3. One row per user: streak, freezes and XP -------------------------------

create table if not exists public.streak_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  current_streak integer not null default 0 check (current_streak >= 0),
  longest_streak integer not null default 0 check (longest_streak >= 0),
  last_active_date date,
  freezes smallint not null default 0 check (freezes between 0 and 2),
  xp integer not null default 0 check (xp >= 0),
  total_saved numeric(14, 2) not null default 0 check (total_saved >= 0),
  updated_at timestamptz not null default now()
);

-- 4. Badges earned ------------------------------------------------------------

create table if not exists public.user_badges (
  user_id uuid not null references auth.users (id) on delete cascade,
  badge_id text not null check (char_length(badge_id) between 1 and 40),
  earned_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);

-- 5. RLS: read your own rows only. No insert/update/delete policies, so the
--    browser can't write these tables directly. Same 2FA rule as other tables.

alter table public.savings_entries enable row level security;
alter table public.daily_actions enable row level security;
alter table public.streak_state enable row level security;
alter table public.user_badges enable row level security;

create policy "Users can view their own savings entries" on public.savings_entries
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can view their own daily actions" on public.daily_actions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can view their own streak" on public.streak_state
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can view their own badges" on public.user_badges
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "Require 2FA when enabled" on public.savings_entries
  as restrictive for all to authenticated
  using ((select public.session_meets_mfa())) with check ((select public.session_meets_mfa()));
create policy "Require 2FA when enabled" on public.daily_actions
  as restrictive for all to authenticated
  using ((select public.session_meets_mfa())) with check ((select public.session_meets_mfa()));
create policy "Require 2FA when enabled" on public.streak_state
  as restrictive for all to authenticated
  using ((select public.session_meets_mfa())) with check ((select public.session_meets_mfa()));
create policy "Require 2FA when enabled" on public.user_badges
  as restrictive for all to authenticated
  using ((select public.session_meets_mfa())) with check ((select public.session_meets_mfa()));

-- 6. The one write path -------------------------------------------------------
-- p_kind: 'save' (needs p_amount, optional p_goal_id), 'challenge' or 'quiz'.
-- "Today" is the user's own day, from profiles.timezone.
-- Returns the new streak state plus any badges earned by this call.

create or replace function public.complete_daily_action(
  p_kind text,
  p_amount numeric default null,
  p_goal_id uuid default null,
  p_challenge_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_tz text;
  v_today date;
  v_first_today boolean;
  v_new_kind boolean;
  v_state public.streak_state;
  v_gap integer;
  v_xp integer;
  v_new_badges text[] := '{}';
  v_badge text;
  v_no_spend integer;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if not public.session_meets_mfa() then
    raise exception 'Two-factor check required' using errcode = '42501';
  end if;
  if p_kind not in ('save', 'challenge', 'quiz') then
    raise exception 'Unknown action %', p_kind using errcode = '22023';
  end if;

  select coalesce(timezone, 'Asia/Kuala_Lumpur') into v_tz from public.profiles where id = v_user;
  begin
    v_today := (now() at time zone coalesce(v_tz, 'Asia/Kuala_Lumpur'))::date;
  exception when others then
    v_today := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  end;

  -- Record a save, and move the goal's progress bar
  if p_kind = 'save' then
    if p_amount is null or p_amount <= 0 or p_amount > 1000000 then
      raise exception 'Amount must be above zero' using errcode = '22023';
    end if;
    if p_goal_id is not null then
      update public.savings_goals
        set saved_amount = saved_amount + round(p_amount, 2)
        where id = p_goal_id and user_id = v_user;
      if not found then
        raise exception 'Goal not found' using errcode = '22023';
      end if;
    end if;
    insert into public.savings_entries (user_id, goal_id, amount, entry_date, challenge_id)
      values (v_user, p_goal_id, round(p_amount, 2), v_today, left(p_challenge_id, 40));
  end if;

  insert into public.streak_state (user_id) values (v_user) on conflict (user_id) do nothing;
  select * into v_state from public.streak_state where user_id = v_user for update;

  v_first_today := v_state.last_active_date is distinct from v_today;

  insert into public.daily_actions (user_id, action_date, kind)
    values (v_user, v_today, p_kind) on conflict do nothing;
  v_new_kind := found;

  -- Streak: once per day
  if v_first_today then
    v_gap := case when v_state.last_active_date is null then null else v_today - v_state.last_active_date end;
    if v_gap = 1 then
      v_state.current_streak := v_state.current_streak + 1;
    elsif v_gap is not null and v_gap > 1 and v_gap - 1 <= v_state.freezes then
      v_state.freezes := v_state.freezes - (v_gap - 1);
      v_state.current_streak := v_state.current_streak + 1;
    else
      v_state.current_streak := 1;
    end if;
    if v_state.current_streak % 7 = 0 and v_state.freezes < 2 then
      v_state.freezes := v_state.freezes + 1;
    end if;
    v_state.last_active_date := v_today;
  end if;

  -- XP: once per kind per day, rewards consistency rather than amount
  v_xp := case when not v_new_kind then 0 when p_kind = 'save' then 10 else 5 end;

  update public.streak_state set
    current_streak = v_state.current_streak,
    longest_streak = greatest(v_state.longest_streak, v_state.current_streak),
    last_active_date = v_state.last_active_date,
    freezes = v_state.freezes,
    xp = xp + v_xp,
    total_saved = total_saved + case when p_kind = 'save' then round(p_amount, 2) else 0 end,
    updated_at = now()
  where user_id = v_user
  returning * into v_state;

  -- Badges
  select count(*) into v_no_spend
  from public.daily_actions
  where user_id = v_user and kind = 'challenge'
    and action_date >= date_trunc('month', v_today)::date;

  foreach v_badge in array array_remove(array[
    case when p_kind = 'save' then 'first_save' end,
    case when v_state.current_streak >= 7 then 'streak_7' end,
    case when v_state.current_streak >= 30 then 'streak_30' end,
    case when v_state.current_streak >= 100 then 'streak_100' end,
    case when v_state.total_saved >= 100 then 'saved_100' end,
    case when v_state.total_saved >= 500 then 'saved_500' end,
    case when v_state.total_saved >= 1000 then 'saved_1000' end,
    case when v_no_spend >= 4 then 'challenges_4_month' end,
    case when exists (
      select 1 from public.savings_goals
      where user_id = v_user and saved_amount >= target_amount
    ) then 'goal_reached' end
  ], null)
  loop
    insert into public.user_badges (user_id, badge_id) values (v_user, v_badge)
      on conflict do nothing;
    if found then
      v_new_badges := v_new_badges || v_badge;
    end if;
  end loop;

  return jsonb_build_object(
    'today', v_today,
    'current_streak', v_state.current_streak,
    'longest_streak', v_state.longest_streak,
    'freezes', v_state.freezes,
    'xp', v_state.xp,
    'xp_gained', v_xp,
    'total_saved', v_state.total_saved,
    'new_badges', to_jsonb(v_new_badges)
  );
end;
$$;

revoke execute on function public.complete_daily_action(text, numeric, uuid, text) from public, anon;
grant execute on function public.complete_daily_action(text, numeric, uuid, text) to authenticated;
