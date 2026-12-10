-- Specific weekdays + streak freezes ("Protector de racha").
--
--  1. habits.weekdays: ISO weekdays (1 = Monday .. 7 = Sunday) a daily habit is due on; null = every
--     day. Only daily habits carry it, so every reader that checks `frequency_type = 'weekly'` keeps
--     working (an older app bundle that never reads the column treats the habit as plain daily).
--  2. streak_freezes: one row protects ONE habit on ONE missed, scheduled local day. Written only
--     by apply_streak_freezes (security definer); clients read their own rows.
--     Allowance: 1 per calendar month of the missed day for everyone, 3 with Plus (has_plus mirrors
--     src/lib/subscription-access.ts: Play entitlement or an unrevoked, unexpired owner gift).
--     Rule: for each missed day of the last 7 local days, oldest first, the habits that had a streak
--     of 1+ going into that day (counted as the app does: done scheduled days, frozen days keep it,
--     rest days skip) get a freeze while the month has some left, longest streak first (then
--     position, id). Deterministic for the same data; idempotent (unique habit/day, on conflict do
--     nothing); a per-user advisory lock serialises concurrent runs so the allowance cannot be
--     overspent. A late check-in for a frozen day (yesterday before noon) refunds the freeze.
--     Weekly habits get none. Freezes never touch retos or groups: those read checkins only.
--  3. Reminders and nudges skip a habit on its rest days (each redefined from 20261210040000).
begin;

-- ============================================================ 1. habits.weekdays
alter table public.habits add column if not exists weekdays smallint[];
alter table public.habits drop constraint if exists habits_weekdays_check;
alter table public.habits add constraint habits_weekdays_check check (
  weekdays is null
  or (
    frequency_type = 'daily'
    and cardinality(weekdays) between 1 and 7
    and weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
    and array_position(weekdays, null) is null
  )
);
grant insert (weekdays), update (weekdays) on public.habits to authenticated;

-- True when `p_day` is a day the habit is due (no weekdays = every day).
create or replace function public.habit_scheduled_on(p_weekdays smallint[], p_day date)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_weekdays is null or extract(isodow from p_day)::smallint = any (p_weekdays);
$$;
revoke execute on function public.habit_scheduled_on(smallint[], date) from public, anon;
grant execute on function public.habit_scheduled_on(smallint[], date) to authenticated, service_role;

-- ============================================================ 2. streak_freezes
create table if not exists public.streak_freezes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  habit_id uuid not null references public.habits (id) on delete cascade,
  local_date date not null,
  created_at timestamptz not null default now(),
  constraint streak_freezes_habit_day_key unique (habit_id, local_date)
);
create index if not exists streak_freezes_user_date_idx on public.streak_freezes (user_id, local_date);

alter table public.streak_freezes enable row level security;
revoke all on public.streak_freezes from public, anon, authenticated;
grant select on public.streak_freezes to authenticated;
grant select, insert, update, delete on public.streak_freezes to service_role;
drop policy if exists streak_freezes_read_own on public.streak_freezes;
create policy streak_freezes_read_own on public.streak_freezes
  for select to authenticated using (user_id = (select auth.uid()));

-- Plus access in SQL (same rule as plusAccess in src/lib/subscription-access.ts). Internal.
create or replace function public.has_plus(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
      select 1 from public.subscription_entitlements e
      where e.user_id = p_user
        and e.status in ('active', 'canceling', 'grace_period')
        and e.expires_at > pg_catalog.now()
    )
    or exists (
      select 1 from public.plus_grants g
      where g.user_id = p_user
        and g.revoked_at is null
        and (g.expires_at is null or g.expires_at > pg_catalog.now())
    );
$$;
revoke execute on function public.has_plus(uuid) from public, anon, authenticated;

create or replace function public.streak_freeze_allowance(p_user uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.has_plus(p_user) then 3 else 1 end;
$$;
revoke execute on function public.streak_freeze_allowance(uuid) from public, anon, authenticated;

-- The habit's streak going into `p_day` (days before it): done scheduled days count, frozen days
-- keep the run, rest days are skipped, the first missed scheduled day ends it. Capped at 400 days
-- (Hoy's history window). Internal.
create or replace function public.habit_streak_before(p_habit uuid, p_weekdays smallint[], p_day date)
returns int
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_day date := p_day - 1;
  v_n int := 0;
  v_i int := 0;
begin
  while v_i < 400 loop
    v_i := v_i + 1;
    if public.habit_scheduled_on(p_weekdays, v_day) then
      if exists (
        select 1 from public.checkins c
        where c.habit_id = p_habit and c.local_date = v_day and c.rejected_at is null
      ) then
        v_n := v_n + 1;
      elsif not exists (
        select 1 from public.streak_freezes f where f.habit_id = p_habit and f.local_date = v_day
      ) then
        exit;
      end if;
    end if;
    v_day := v_day - 1;
  end loop;
  return v_n;
end;
$$;
revoke execute on function public.habit_streak_before(uuid, smallint[], date) from public, anon, authenticated;

-- Spends the user's freezes on the missed days of the last 7 local days (see the header). Returns
-- how many it wrote. Internal: clients go through claim_streak_freezes, the cron through
-- apply_streak_freezes_for.
create or replace function public.apply_streak_freezes(p_user uuid)
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_today date;
  v_allow int;
  v_day date;
  v_used int;
  v_added int := 0;
  r record;
begin
  select p.timezone into v_tz from public.profiles p where p.id = p_user and p.deleted_at is null;
  if v_tz is null then
    return 0;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('streak_freezes:' || p_user::text, 0));
  v_today := (pg_catalog.now() at time zone v_tz)::date;
  v_allow := public.streak_freeze_allowance(p_user);

  for v_day in select (v_today - g)::date from pg_catalog.generate_series(7, 1, -1) g loop
    select count(*)::int into v_used
    from public.streak_freezes f
    where f.user_id = p_user
      and f.local_date >= pg_catalog.date_trunc('month', v_day)::date
      and f.local_date < (pg_catalog.date_trunc('month', v_day) + interval '1 month')::date;
    continue when v_used >= v_allow;

    for r in
      select h.id, public.habit_streak_before(h.id, h.weekdays, v_day) as streak
      from public.habits h
      where h.user_id = p_user
        and h.archived_at is null
        and h.frequency_type = 'daily'
        and (h.created_at at time zone v_tz)::date < v_day
        and public.habit_scheduled_on(h.weekdays, v_day)
        and not exists (
          select 1 from public.checkins c
          where c.habit_id = h.id and c.local_date = v_day and c.rejected_at is null
        )
        and not exists (
          select 1 from public.streak_freezes f where f.habit_id = h.id and f.local_date = v_day
        )
      order by 2 desc, h.position, h.id
    loop
      exit when v_used >= v_allow or r.streak < 1;
      insert into public.streak_freezes (user_id, habit_id, local_date)
      values (p_user, r.id, v_day)
      on conflict (habit_id, local_date) do nothing;
      if found then
        v_used := v_used + 1;
        v_added := v_added + 1;
      end if;
    end loop;
  end loop;
  return v_added;
end;
$$;
revoke execute on function public.apply_streak_freezes(uuid) from public, anon, authenticated;

-- The cron (streak push) applies freezes for a batch of users before counting streaks.
create or replace function public.apply_streak_freezes_for(p_users uuid[])
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_total int := 0;
begin
  if p_users is null or cardinality(p_users) > 500 then
    raise exception 'between 0 and 500 users';
  end if;
  foreach v_user in array p_users loop
    v_total := v_total + public.apply_streak_freezes(v_user);
  end loop;
  return v_total;
end;
$$;
revoke execute on function public.apply_streak_freezes_for(uuid[]) from public, anon, authenticated;
grant execute on function public.apply_streak_freezes_for(uuid[]) to service_role;

-- The signed-in user's freezes: applies pending ones, then answers this month's allowance and use
-- (local month) and every freeze of the last 400 days as [{habit_id, local_date}].
create or replace function public.claim_streak_freezes()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_tz text;
  v_today date;
  v_month date;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select p.timezone into v_tz from public.profiles p where p.id = v_uid and p.deleted_at is null;
  if v_tz is null then
    return jsonb_build_object('allowance', 0, 'used', 0, 'freezes', '[]'::jsonb);
  end if;
  perform public.apply_streak_freezes(v_uid);
  v_today := (pg_catalog.now() at time zone v_tz)::date;
  v_month := pg_catalog.date_trunc('month', v_today)::date;
  return jsonb_build_object(
    'allowance', public.streak_freeze_allowance(v_uid),
    'used', (
      select count(*) from public.streak_freezes f
      where f.user_id = v_uid and f.local_date >= v_month and f.local_date < (v_month + interval '1 month')::date
    ),
    'freezes', coalesce((
      select jsonb_agg(jsonb_build_object('habit_id', f.habit_id, 'local_date', f.local_date) order by f.local_date, f.habit_id)
      from public.streak_freezes f
      where f.user_id = v_uid and f.local_date >= v_today - 400
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.claim_streak_freezes() from public, anon;
grant execute on function public.claim_streak_freezes() to authenticated;

-- A counted check-in on a frozen day makes the freeze pointless: give it back.
create or replace function public.refund_streak_freeze()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.rejected_at is null then
    delete from public.streak_freezes f where f.habit_id = new.habit_id and f.local_date = new.local_date;
  end if;
  return null;
end;
$$;
revoke execute on function public.refund_streak_freeze() from public, anon, authenticated;
drop trigger if exists checkins_refund_streak_freeze on public.checkins;
create trigger checkins_refund_streak_freeze
  after insert or update of rejected_at on public.checkins
  for each row execute function public.refund_streak_freeze();

-- ============================================================ 3. rest days: no reminders, no nudges
create or replace function public.nudge_pending_habit(p_receiver uuid, p_day date)
returns table (id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select h.id, h.name
  from public.habits h
  where h.user_id = p_receiver
    and h.archived_at is null
    and h.visibility <> 'private'
    and public.habit_scheduled_on(h.weekdays, p_day)
    and not exists (
      select 1 from public.checkins c
      where c.habit_id = h.id and c.local_date = p_day and c.rejected_at is null
    )
    and (
      h.frequency_type <> 'weekly'
      or (
        select count(*) from public.checkins c
        where c.habit_id = h.id and c.rejected_at is null
          and c.local_date between p_day - (extract(isodow from p_day)::int - 1)
                               and p_day - (extract(isodow from p_day)::int - 1) + 6
      ) < coalesce(h.target_per_week, 1)
    )
  order by h.position, h.created_at, h.id
  limit 1;
$$;
revoke execute on function public.nudge_pending_habit(uuid, date) from public, anon, authenticated;

create or replace function public.habit_reminder_candidates()
returns table (user_id uuid, timezone text, habit_id uuid, habit_name text, reminder_time time)
language sql
stable
security definer
set search_path = ''
as $$
  with u as (
    select p.id, p.timezone, (pg_catalog.now() at time zone p.timezone)::date as today
    from public.profiles p
    where p.deleted_at is null
      and p.notify_reminder
      and not exists (select 1 from auth.users au where au.id = p.id and au.banned_until > pg_catalog.now())
      and (
        exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
        or exists (select 1 from public.device_push_tokens d where d.user_id = p.id)
      )
  )
  select u.id, u.timezone, h.id, h.name, h.reminder_time
  from u
  join public.habits h on h.user_id = u.id
  where h.archived_at is null
    and h.reminder_time is not null
    and public.habit_scheduled_on(h.weekdays, u.today)
    and not exists (
      select 1 from public.checkins c
      where c.habit_id = h.id and c.local_date = u.today and c.rejected_at is null
    )
    and (
      h.frequency_type <> 'weekly'
      or (
        select count(*) from public.checkins c
        where c.habit_id = h.id and c.rejected_at is null
          and c.local_date between u.today - (extract(isodow from u.today)::int - 1)
                               and u.today - (extract(isodow from u.today)::int - 1) + 6
      ) < coalesce(h.target_per_week, 1)
    )
  order by h.id;
$$;
revoke execute on function public.habit_reminder_candidates() from public, anon, authenticated;
grant execute on function public.habit_reminder_candidates() to service_role;

create or replace function public.reminder_candidates()
returns table (user_id uuid, timezone text, reminder_time time, pending_today boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with u as (
    select p.id, p.timezone, p.reminder_time, (pg_catalog.now() at time zone p.timezone)::date as today
    from public.profiles p
    where p.deleted_at is null
      and p.notify_reminder
      -- a banned account (admin panel) gets no reminders while the ban lasts
      and not exists (select 1 from auth.users au where au.id = p.id and au.banned_until > pg_catalog.now())
      and (
        exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
        or exists (select 1 from public.device_push_tokens d where d.user_id = p.id)
      )
  )
  select u.id, u.timezone, u.reminder_time,
    exists (
      select 1 from public.habits h
      where h.user_id = u.id
        and h.archived_at is null
        -- a habit with its own reminder time gets its own push instead
        and h.reminder_time is null
        -- a habit resting today is not pending
        and public.habit_scheduled_on(h.weekdays, u.today)
        and not exists (
          select 1 from public.checkins c
          where c.habit_id = h.id and c.local_date = u.today and c.rejected_at is null
        )
        and (
          h.frequency_type <> 'weekly'
          or (
            select count(*) from public.checkins c
            where c.habit_id = h.id and c.rejected_at is null
              and c.local_date between u.today - (extract(isodow from u.today)::int - 1)
                                   and u.today - (extract(isodow from u.today)::int - 1) + 6
          ) < coalesce(h.target_per_week, 1)
        )
    )
  from u
  order by u.id;
$$;
revoke execute on function public.reminder_candidates() from public, anon, authenticated;
grant execute on function public.reminder_candidates() to service_role;

-- ============================================================ 4. public profile: the habit's days
-- Same as 0016_avatar_presets plus 'weekdays' (an added key: older readers ignore it), so the
-- public streak skips rest days like the owner's own. Freezes stay private (never exposed here).
create or replace function public.public_profile(p_username text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_profile record;
  v_habits jsonb;
begin
  select p.id, p.username::text as username, p.display_name, p.avatar_path, p.avatar_updated_at, p.avatar_preset
    into v_profile
  from public.profiles p
  where p.username = p_username::extensions.citext and p.deleted_at is null;
  if not found then
    return null;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'name', h.name,
      'icon', h.icon,
      'color', h.color,
      'frequencyType', h.frequency_type,
      'targetPerWeek', h.target_per_week,
      'weekdays', h.weekdays,
      'dates', coalesce((
        select jsonb_agg(to_char(c.local_date, 'YYYY-MM-DD') order by c.local_date)
        from public.checkins c
        where c.habit_id = h.id
          and c.rejected_at is null
          and c.local_date >= current_date - 182
      ), '[]'::jsonb)
    ) order by h.created_at), '[]'::jsonb)
    into v_habits
  from public.habits h
  where h.user_id = v_profile.id and h.visibility = 'public' and h.archived_at is null;

  if jsonb_array_length(v_habits) = 0 and (select auth.uid()) is null then
    return null;
  end if;

  return jsonb_build_object(
    'username', v_profile.username,
    'displayName', v_profile.display_name,
    'avatarPath', v_profile.avatar_path,
    'avatarUpdatedAt', v_profile.avatar_updated_at,
    'avatarPreset', v_profile.avatar_preset,
    'habits', v_habits
  );
end;
$$;
revoke execute on function public.public_profile(text) from public;
grant execute on function public.public_profile(text) to anon, authenticated;

commit;
