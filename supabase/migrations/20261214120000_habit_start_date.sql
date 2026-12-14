-- Habit start date: "empieza el lunes".
--
-- A habit with a future start is stored archived with habits.starts_on set ("scheduled"). Every reader
-- already hides archived habits (Hoy, reminders, streak freezes, debts, friends, widget), so nothing
-- else changes while it waits. On its start day, in the owner's zone, activate_due_habits() un-archives
-- it, clears starts_on and moves created_at to local midnight of that day: every "since creation" floor
-- (streak freezes, weekly summary) then begins on the day the owner chose.
--
-- starts_on is not client-writable. schedule_habit sets, moves or cancels it; activate_due_habits clears it.

begin;

alter table public.habits add column if not exists starts_on date;
-- scheduled implies archived: a habit is never both waiting and live
alter table public.habits drop constraint if exists habits_scheduled_is_archived;
alter table public.habits add constraint habits_scheduled_is_archived
  check (starts_on is null or archived_at is not null);
-- the activation sweep reads only the few scheduled rows
create index if not exists habits_starts_on_idx on public.habits (starts_on) where starts_on is not null;

-- Sets, moves or cancels the caller's habit start day.
--   p_starts_on in (local today, local today + 365]: the habit waits until that day.
--   p_starts_on null: a scheduled habit starts now; a live one is left alone.
-- Only a habit without history can be scheduled (new, or already scheduled): this never hides a habit
-- the owner has been tracking.
create or replace function public.schedule_habit(p_habit uuid, p_starts_on date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_starts date;
  v_archived timestamptz;
  v_today date;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  select h.starts_on, h.archived_at into v_starts, v_archived
  from public.habits h
  where h.id = p_habit and h.user_id = v_uid
  for update;
  if not found then
    raise exception 'habit_not_found';
  end if;

  if p_starts_on is null then
    if v_starts is not null then
      update public.habits
      set starts_on = null, archived_at = null, created_at = pg_catalog.now()
      where id = p_habit;
    end if;
    return;
  end if;

  select (pg_catalog.now() at time zone coalesce(p.timezone, 'UTC'))::date into v_today
  from public.profiles p where p.id = v_uid;
  v_today := coalesce(v_today, (pg_catalog.now() at time zone 'UTC')::date);
  if p_starts_on <= v_today or p_starts_on > v_today + 365 then
    raise exception 'invalid_start_date';
  end if;

  if v_starts is null and (
    v_archived is not null
    or exists (select 1 from public.checkins c where c.habit_id = p_habit)
    or exists (select 1 from public.checkin_items ci where ci.habit_id = p_habit)
  ) then
    raise exception 'habit_already_started';
  end if;

  update public.habits
  set starts_on = p_starts_on, archived_at = coalesce(archived_at, pg_catalog.now())
  where id = p_habit;
end;
$$;
revoke execute on function public.schedule_habit(uuid, date) from public, anon;
grant execute on function public.schedule_habit(uuid, date) to authenticated;

-- Starts every scheduled habit whose day has come in its owner's zone. A signed-in caller starts only
-- their own (Hoy calls it when the owner opens the app before the cron); the service role starts
-- everyone's (the 15-minute reminders cron). One habit a guard refuses never blocks the rest.
-- Returns how many started.
create or replace function public.activate_due_habits()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count integer := 0;
  r record;
begin
  for r in
    select h.id, h.starts_on, coalesce(p.timezone, 'UTC') as tz
    from public.habits h
    left join public.profiles p on p.id = h.user_id
    where h.starts_on is not null
      and (v_uid is null or h.user_id = v_uid)
      and h.starts_on <= (pg_catalog.now() at time zone coalesce(p.timezone, 'UTC'))::date
    order by h.starts_on, h.id
    for update of h skip locked
  loop
    begin
      update public.habits
      set archived_at = null,
          starts_on = null,
          -- local midnight of the start day, never in the future
          created_at = least(pg_catalog.now(), r.starts_on::timestamp at time zone r.tz)
      where id = r.id;
      v_count := v_count + 1;
    exception when others then
      raise warning 'activate_due_habits: habit % not started: %', r.id, sqlerrm;
    end;
  end loop;
  return v_count;
end;
$$;
revoke execute on function public.activate_due_habits() from public, anon;
grant execute on function public.activate_due_habits() to authenticated, service_role;

commit;
