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
--     Launch floor: no freeze is ever written for a day before streak_freeze_floor() (2026-12-10,
--     mirrored as FREEZE_LAUNCH_DATE in src/domain/streak-freeze.ts), so the first month is not
--     spent on misses from before the feature existed. Each run first deletes freezes whose day has
--     a counted check-in (covers a check-in racing the refund trigger) before counting usage.
--  3. habit_schedules: the weekday history. "Due on day D" uses the schedule effective on D, so
--     changing the days never rewrites the past (dropping a missed Tuesday does not restore a
--     streak). A trigger writes it (effective from the owner's local today); readable like the
--     habit; no client writes.
--  4. habit_streak_extras / public_profile: frozen days and schedules of habits the caller can see
--     (owner, or a friend for non-private habits; public habits on the public profile), so every
--     viewer counts the same streak as the owner.
--  5. Reminders and nudges skip a habit on its rest days (each redefined from 20261210040000).
begin;

-- ============================================================ 1. habits.weekdays
alter table public.habits add column if not exists weekdays smallint[];
-- 1..7 distinct ISO weekdays, at least one (used by the check constraint below)
create or replace function public.weekdays_valid(p_weekdays smallint[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select cardinality(p_weekdays) between 1 and 7
    and p_weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
    and array_position(p_weekdays, null) is null
    and cardinality(p_weekdays) = (select count(distinct d) from unnest(p_weekdays) d);
$$;
revoke execute on function public.weekdays_valid(smallint[]) from public, anon;
grant execute on function public.weekdays_valid(smallint[]) to authenticated, service_role;

alter table public.habits drop constraint if exists habits_weekdays_check;
alter table public.habits add constraint habits_weekdays_check check (
  weekdays is null or (frequency_type = 'daily' and public.weekdays_valid(weekdays))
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

-- ============================================================ habit_schedules (weekday history)
create table if not exists public.habit_schedules (
  habit_id uuid not null references public.habits (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  effective_from date not null,
  weekdays smallint[],
  created_at timestamptz not null default now(),
  primary key (habit_id, effective_from)
);
alter table public.habit_schedules enable row level security;
revoke all on public.habit_schedules from public, anon, authenticated;
grant select on public.habit_schedules to authenticated;
grant select, insert, update, delete on public.habit_schedules to service_role;
drop policy if exists habit_schedules_read_like_habit on public.habit_schedules;
-- readable exactly when the habit is (habits RLS: owner, or a friend for a non-private habit)
create policy habit_schedules_read_like_habit on public.habit_schedules
  for select to authenticated
  using (exists (select 1 from public.habits h where h.id = habit_schedules.habit_id));

-- Insert: from the habit's creation day (owner's zone). Update of the days: from the owner's local
-- today (a same-day change overwrites that day's row). Weekly habits store null.
create or replace function public.record_habit_schedule()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_day date;
begin
  if tg_op = 'UPDATE' and new.weekdays is not distinct from old.weekdays then
    return null;
  end if;
  select coalesce(p.timezone, 'UTC') into v_tz from public.profiles p where p.id = new.user_id;
  v_tz := coalesce(v_tz, 'UTC');
  v_day := case when tg_op = 'INSERT' then (new.created_at at time zone v_tz)::date
                else (pg_catalog.now() at time zone v_tz)::date end;
  insert into public.habit_schedules (habit_id, user_id, effective_from, weekdays)
  values (new.id, new.user_id, v_day, new.weekdays)
  on conflict (habit_id, effective_from) do update set weekdays = excluded.weekdays;
  return null;
end;
$$;
revoke execute on function public.record_habit_schedule() from public, anon, authenticated;
drop trigger if exists habits_record_schedule on public.habits;
create trigger habits_record_schedule
  after insert or update of weekdays, frequency_type on public.habits
  for each row execute function public.record_habit_schedule();

-- one row per existing habit, from its creation day
insert into public.habit_schedules (habit_id, user_id, effective_from, weekdays)
select h.id, h.user_id, (h.created_at at time zone coalesce(p.timezone, 'UTC'))::date, h.weekdays
from public.habits h
left join public.profiles p on p.id = h.user_id
on conflict (habit_id, effective_from) do nothing;

-- The weekdays in force on `p_day`: the latest schedule from that day or before; a day before the
-- first schedule uses the first one; no schedule at all uses the habit's current days. Internal.
create or replace function public.habit_weekdays_on(p_habit uuid, p_day date)
returns smallint[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v smallint[];
begin
  select s.weekdays into v from public.habit_schedules s
  where s.habit_id = p_habit and s.effective_from <= p_day
  order by s.effective_from desc limit 1;
  if found then
    return v;
  end if;
  select s.weekdays into v from public.habit_schedules s
  where s.habit_id = p_habit order by s.effective_from limit 1;
  if found then
    return v;
  end if;
  select h.weekdays into v from public.habits h where h.id = p_habit;
  return v;
end;
$$;
revoke execute on function public.habit_weekdays_on(uuid, date) from public, anon, authenticated;

create or replace function public.habit_due_on(p_habit uuid, p_day date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.habit_scheduled_on(public.habit_weekdays_on(p_habit, p_day), p_day);
$$;
revoke execute on function public.habit_due_on(uuid, date) from public, anon, authenticated;

-- No freeze is written for a day before the feature launched (mirror: FREEZE_LAUNCH_DATE).
create or replace function public.streak_freeze_floor()
returns date
language sql
immutable
set search_path = ''
as $$
  select date '2026-12-10';
$$;
revoke execute on function public.streak_freeze_floor() from public, anon, authenticated;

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
-- (Hoy's history window). Each day is judged by the schedule in force that day. Internal.
drop function if exists public.habit_streak_before(uuid, smallint[], date);
create or replace function public.habit_streak_before(p_habit uuid, p_day date)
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
    if public.habit_due_on(p_habit, v_day) then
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
revoke execute on function public.habit_streak_before(uuid, date) from public, anon, authenticated;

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

  -- refund race: a freeze on a day that has a counted check-in is pointless; give it back first
  delete from public.streak_freezes f
  where f.user_id = p_user
    and exists (
      select 1 from public.checkins c
      where c.habit_id = f.habit_id and c.local_date = f.local_date and c.rejected_at is null
    );

  for v_day in select (v_today - g)::date from pg_catalog.generate_series(7, 1, -1) g loop
    continue when v_day < public.streak_freeze_floor();
    select count(*)::int into v_used
    from public.streak_freezes f
    where f.user_id = p_user
      and f.local_date >= pg_catalog.date_trunc('month', v_day)::date
      and f.local_date < (pg_catalog.date_trunc('month', v_day) + interval '1 month')::date;
    continue when v_used >= v_allow;

    for r in
      select h.id, public.habit_streak_before(h.id, v_day) as streak
      from public.habits h
      where h.user_id = p_user
        and h.archived_at is null
        and h.frequency_type = 'daily'
        and (h.created_at at time zone v_tz)::date < v_day
        and public.habit_due_on(h.id, v_day)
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
    ), '[]'::jsonb),
    'schedules', coalesce((
      select jsonb_agg(jsonb_build_object('habit_id', s.habit_id, 'from', s.effective_from, 'weekdays', s.weekdays)
        order by s.habit_id, s.effective_from)
      from public.habit_schedules s
      where s.user_id = v_uid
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

-- Frozen days (last 400) and schedules of the habits the caller can see, exactly like their
-- check-ins: the owner, or a friend for a non-private habit. Unknown or hidden ids are left out.
create or replace function public.habit_streak_extras(p_habit_ids uuid[])
returns table (habit_id uuid, frozen date[], schedules jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_habit_ids is null or cardinality(p_habit_ids) > 500 then
    raise exception 'between 0 and 500 habits';
  end if;
  return query
  select h.id,
    coalesce((
      select array_agg(f.local_date order by f.local_date) from public.streak_freezes f
      where f.habit_id = h.id and f.local_date >= current_date - 400
    ), '{}'::date[]),
    coalesce((
      select jsonb_agg(jsonb_build_object('from', s.effective_from, 'weekdays', s.weekdays) order by s.effective_from)
      from public.habit_schedules s where s.habit_id = h.id
    ), '[]'::jsonb)
  from public.habits h
  where h.id = any (p_habit_ids)
    and (h.user_id = v_uid or (h.visibility <> 'private' and public.is_friend(v_uid, h.user_id)));
end;
$$;
revoke execute on function public.habit_streak_extras(uuid[]) from public, anon;
grant execute on function public.habit_streak_extras(uuid[]) to authenticated;

-- ============================================================ 5. rest days: no reminders, no nudges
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

-- ============================================================ 6. public profile: days, schedules, freezes
-- Same as 0016_avatar_presets plus 'weekdays', 'schedules' and 'frozen' (added keys: older readers
-- ignore them), so the public streak is the owner's own. Only public habits are listed here.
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
      'frozen', coalesce((
        select jsonb_agg(to_char(f.local_date, 'YYYY-MM-DD') order by f.local_date)
        from public.streak_freezes f
        where f.habit_id = h.id and f.local_date >= current_date - 182
      ), '[]'::jsonb),
      'schedules', coalesce((
        select jsonb_agg(jsonb_build_object('from', to_char(s.effective_from, 'YYYY-MM-DD'), 'weekdays', s.weekdays) order by s.effective_from)
        from public.habit_schedules s where s.habit_id = h.id
      ), '[]'::jsonb),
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
