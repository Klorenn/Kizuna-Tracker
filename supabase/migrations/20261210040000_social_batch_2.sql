-- Social batch 2.
--  1. checkin_reactions: one emoji (🔥 💪 👏 ❤️) per user per check-in, visible to whoever can see the
--     check-in (its owner and accepted friends when the habit is not private: the checkins RLS, read
--     through the policy's subquery). Written through react_to_checkin(), which also stores the owner's
--     checkin_reaction notification at most once per reactor and check-in (partial unique index on
--     notifications), never for your own check-in. profiles.notify_social (default true) is the
--     opt-out of social pushes: with it off (or the owner banned) the row is stored already pushed
--     (in-app only). Rejected check-ins take no reactions.
--  2. nudges: "Darle un empujón" to a friend with a habit still pending in their local today. One per
--     sender -> receiver per receiver-local day (primary key). send_nudge() names only a habit the
--     sender can see (not private), the first in the receiver's own order; nudge_state() drives the
--     button. A banned receiver gets it in-app only. Clients only read their own rows.
--  3. habits.reminder_time (optional): the reminders cron sends "Te falta Leer hoy" at that local time
--     when the habit is still pending (habit_reminder_candidates(), service_role only), deduped in
--     notification_log with kind 'habit_reminder:<habit id>'. reminder_candidates() (same signature)
--     leaves those habits out of the daily reminder. notify_reminder off still means no reminders.
--  4. habits.position: the owner's order on Hoy (backfilled by creation; a new habit goes last via a
--     trigger). move_habit() moves one of your own live habits up or down; clients never write it.
--  5. (calendar cells: UI only, nothing here)
--  6. notification_targets() (streak_risk / weekly_summary) skips banned accounts, like the reminders.
-- Idempotent: safe to run twice.
begin;

-- ============================================================ social pushes opt-out
alter table public.profiles add column if not exists notify_social boolean not null default true;
grant update (notify_social) on public.profiles to authenticated;

-- A banned account gets no pushes (like the scheduled ones): social rows are stored already pushed.
create or replace function public.is_banned(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from auth.users au where au.id = p_user and au.banned_until > pg_catalog.now());
$$;
revoke execute on function public.is_banned(uuid) from public, anon, authenticated;

-- ============================================================ 1. reactions
create table if not exists public.checkin_reactions (
  checkin_id uuid not null references public.checkins (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (emoji in ('🔥', '💪', '👏', '❤️')),
  created_at timestamptz not null default now(),
  primary key (checkin_id, user_id)
);
create index if not exists checkin_reactions_user_idx on public.checkin_reactions (user_id);
alter table public.checkin_reactions enable row level security;
revoke all on public.checkin_reactions from public, anon, authenticated;
grant select, insert, delete on public.checkin_reactions to authenticated;
grant update (emoji) on public.checkin_reactions to authenticated;
grant select, insert, update, delete on public.checkin_reactions to service_role;

drop policy if exists checkin_reactions_select on public.checkin_reactions;
create policy checkin_reactions_select on public.checkin_reactions
  for select to authenticated
  -- the checkins RLS applies inside: owner, or a friend when the habit is not private
  using (exists (select 1 from public.checkins c where c.id = checkin_id));
drop policy if exists checkin_reactions_insert on public.checkin_reactions;
create policy checkin_reactions_insert on public.checkin_reactions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.checkins c where c.id = checkin_id));
drop policy if exists checkin_reactions_update on public.checkin_reactions;
create policy checkin_reactions_update on public.checkin_reactions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.checkins c where c.id = checkin_id));
drop policy if exists checkin_reactions_delete on public.checkin_reactions;
create policy checkin_reactions_delete on public.checkin_reactions
  for delete to authenticated
  using (user_id = (select auth.uid()));

drop trigger if exists checkin_reactions_forbid_deleted_actor on public.checkin_reactions;
create trigger checkin_reactions_forbid_deleted_actor before insert or update or delete on public.checkin_reactions
  for each statement execute function public.forbid_deleted_actor();

-- at most one reaction notification per reactor and check-in, whatever they toggle afterwards
create unique index if not exists notifications_checkin_reaction_once
  on public.notifications (user_id, (payload ->> 'checkin_id'), (payload ->> 'from_id'))
  where type = 'checkin_reaction';

-- Sets (or with a null emoji removes) the caller's reaction. Returns the stored emoji (null when removed).
create or replace function public.react_to_checkin(p_checkin uuid, p_emoji text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_owner uuid;
  v_habit text;
  v_visibility text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_emoji is not null and p_emoji not in ('🔥', '💪', '👏', '❤️') then
    raise exception 'invalid_emoji';
  end if;
  select c.user_id, h.name, h.visibility into v_owner, v_habit, v_visibility
  from public.checkins c
  join public.habits h on h.id = c.habit_id
  join public.profiles p on p.id = c.user_id and p.deleted_at is null
  where c.id = p_checkin and c.rejected_at is null;
  if not found or not (v_owner = v_uid or (v_visibility <> 'private' and public.is_friend(v_uid, v_owner))) then
    raise exception 'checkin_not_found';
  end if;

  if p_emoji is null then
    delete from public.checkin_reactions where checkin_id = p_checkin and user_id = v_uid;
    return null;
  end if;

  insert into public.checkin_reactions (checkin_id, user_id, emoji)
  values (p_checkin, v_uid, p_emoji)
  on conflict (checkin_id, user_id) do update set emoji = excluded.emoji;

  if v_owner <> v_uid then
    insert into public.notifications (user_id, type, payload, pushed_at)
    select v_owner, 'checkin_reaction',
      pg_catalog.jsonb_build_object(
        'from_id', me.id, 'from_username', me.username::text, 'from_name', me.display_name,
        'checkin_id', p_checkin, 'habit_name', v_habit, 'emoji', p_emoji),
      case when owner.notify_social and not public.is_banned(v_owner) then null else pg_catalog.now() end
    from public.profiles me, public.profiles owner
    where me.id = v_uid and owner.id = v_owner
    on conflict (user_id, (payload ->> 'checkin_id'), (payload ->> 'from_id')) where type = 'checkin_reaction' do nothing;
  end if;
  return p_emoji;
end;
$$;
revoke execute on function public.react_to_checkin(uuid, text) from public, anon;
grant execute on function public.react_to_checkin(uuid, text) to authenticated;

-- The reactions of a page of check-ins with each reactor's name, in one read (the feed batches it).
-- SECURITY INVOKER: the reactions RLS decides what comes back.
create or replace function public.checkin_reactions_for(p_checkins uuid[])
returns table (checkin_id uuid, user_id uuid, emoji text, display_name text)
language sql
stable
security invoker
set search_path = ''
as $$
  select r.checkin_id, r.user_id, r.emoji, pp.display_name
  from public.checkin_reactions r
  left join public.public_profiles pp on pp.id = r.user_id
  where r.checkin_id = any (p_checkins)
  order by r.created_at, r.user_id
  limit 2000;
$$;
revoke execute on function public.checkin_reactions_for(uuid[]) from public, anon;
grant execute on function public.checkin_reactions_for(uuid[]) to authenticated;

-- ============================================================ 2. nudges
create table if not exists public.nudges (
  sender_id uuid not null references public.profiles (id) on delete cascade,
  receiver_id uuid not null references public.profiles (id) on delete cascade,
  -- the receiver's local day: one nudge per sender and receiver per day, server-enforced
  local_date date not null,
  habit_id uuid references public.habits (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (sender_id, receiver_id, local_date),
  check (sender_id <> receiver_id)
);
create index if not exists nudges_receiver_idx on public.nudges (receiver_id, local_date);
create index if not exists nudges_habit_idx on public.nudges (habit_id);
alter table public.nudges enable row level security;
revoke all on public.nudges from public, anon, authenticated;
-- written only by send_nudge(): reading is for the two people involved
grant select on public.nudges to authenticated;
grant select, insert, update, delete on public.nudges to service_role;
drop policy if exists nudges_select_party on public.nudges;
create policy nudges_select_party on public.nudges
  for select to authenticated
  using ((select auth.uid()) in (sender_id, receiver_id));
drop trigger if exists nudges_forbid_deleted_actor on public.nudges;
create trigger nudges_forbid_deleted_actor before insert or update or delete on public.nudges
  for each statement execute function public.forbid_deleted_actor();

-- habits.position (see 4. habit order); declared here because nudge_pending_habit orders by it
alter table public.habits add column if not exists position integer;
-- existing habits keep their creation order
update public.habits h set position = o.rn
from (
  select id, (row_number() over (partition by user_id order by created_at, id) - 1)::int as rn
  from public.habits
) o
where h.id = o.id and h.position is null;
alter table public.habits alter column position set not null;
create index if not exists habits_user_position_idx on public.habits (user_id, position, created_at);

-- The first habit (in the receiver's own order) of `p_receiver` still pending on `p_day` that a friend can see (not private, not
-- archived; a weekly habit only while its week target is not met). Internal: no client grant.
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

-- 'sent' (already nudged today), 'available' (a visible habit is pending today) or 'none'.
create or replace function public.nudge_state(p_receiver uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_day date;
begin
  if v_uid is null or p_receiver is null or p_receiver = v_uid or not public.is_friend(v_uid, p_receiver) then
    return 'none';
  end if;
  select (pg_catalog.now() at time zone p.timezone)::date into v_day
  from public.profiles p where p.id = p_receiver and p.deleted_at is null;
  if v_day is null then
    return 'none';
  end if;
  if exists (select 1 from public.nudges n where n.sender_id = v_uid and n.receiver_id = p_receiver and n.local_date = v_day) then
    return 'sent';
  end if;
  if exists (select 1 from public.nudge_pending_habit(p_receiver, v_day)) then
    return 'available';
  end if;
  return 'none';
end;
$$;
revoke execute on function public.nudge_state(uuid) from public, anon;
grant execute on function public.nudge_state(uuid) to authenticated;

-- Nudges a friend about a habit still pending in their local today; returns that habit's name. Stores
-- the receiver's nudge notification (already pushed when they turned social pushes off).
create or replace function public.send_nudge(p_receiver uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_receiver public.profiles%rowtype;
  v_day date;
  v_habit_id uuid;
  v_habit text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_receiver is null or p_receiver = v_uid or not public.is_friend(v_uid, p_receiver) then
    raise exception 'not_friends';
  end if;
  select p.* into v_receiver from public.profiles p where p.id = p_receiver and p.deleted_at is null;
  if not found then
    raise exception 'not_friends';
  end if;
  v_day := (pg_catalog.now() at time zone v_receiver.timezone)::date;
  select x.id, x.name into v_habit_id, v_habit from public.nudge_pending_habit(p_receiver, v_day) x;
  if v_habit_id is null then
    raise exception 'nothing_pending';
  end if;
  insert into public.nudges (sender_id, receiver_id, local_date, habit_id)
  values (v_uid, p_receiver, v_day, v_habit_id)
  on conflict do nothing;
  if not found then
    raise exception 'already_nudged';
  end if;
  insert into public.notifications (user_id, type, payload, pushed_at)
  select p_receiver, 'nudge',
    pg_catalog.jsonb_build_object('from_id', me.id, 'from_username', me.username::text, 'from_name', me.display_name, 'habit_name', v_habit),
    case when v_receiver.notify_social and not public.is_banned(p_receiver) then null else pg_catalog.now() end
  from public.profiles me
  where me.id = v_uid;
  return v_habit;
end;
$$;
revoke execute on function public.send_nudge(uuid) from public, anon;
grant execute on function public.send_nudge(uuid) to authenticated;

-- ============================================================ 3. per-habit reminder time
alter table public.habits add column if not exists reminder_time time;
grant insert (reminder_time), update (reminder_time) on public.habits to authenticated;

-- notification_log dedupes a habit reminder per habit and local day: kind 'habit_reminder:<habit id>'
do $$
declare
  cname text;
begin
  select c.conname into cname
  from pg_constraint c
  where c.conrelid = 'public.notification_log'::regclass
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%kind%';
  if cname is not null then
    execute format('alter table public.notification_log drop constraint %I', cname);
  end if;
end $$;
alter table public.notification_log
  add constraint notification_log_kind_check
  check (
    kind in ('streak_risk', 'weekly_summary', 'outing_month_nudge')
    or kind ~ '^habit_reminder:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  );

-- Live habits with their own reminder time that are still pending in the owner's local today, for
-- the reminders cron to match against the local time in code. Same gates as the daily reminder:
-- reminders on (notify_reminder off = no reminders at all), not banned, a push channel.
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

-- The daily reminder only counts habits without their own time (same signature as 20261210030000).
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

-- ============================================================ 4. habit order
-- (habits.position itself is declared in section 2: nudge_pending_habit orders by it)

-- a new habit goes last among its owner's habits (clients never write position directly)
create or replace function public.habits_position_last()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.position is null then
    select coalesce(max(h.position) + 1, 0) into new.position from public.habits h where h.user_id = new.user_id;
  end if;
  return new;
end;
$$;
revoke execute on function public.habits_position_last() from public, anon, authenticated;
drop trigger if exists habits_position_last on public.habits;
create trigger habits_position_last before insert on public.habits
  for each row execute function public.habits_position_last();

-- Moves one of the caller's live habits one place up or down among their live habits (Hoy "Ordenar").
-- Returns false at either end. Renumbers the live list densely first, so old gaps or ties never stall it.
create or replace function public.move_habit(p_habit uuid, p_direction text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_pos int;
  v_other uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_direction is null or p_direction not in ('up', 'down') then
    raise exception 'invalid_direction';
  end if;
  if not exists (select 1 from public.habits h where h.id = p_habit and h.user_id = v_uid and h.archived_at is null) then
    raise exception 'habit_not_found';
  end if;
  -- one reorder at a time per owner
  perform 1 from public.habits h where h.user_id = v_uid and h.archived_at is null order by h.id for update;
  update public.habits h set position = o.rn
  from (
    select x.id, (row_number() over (order by x.position, x.created_at, x.id) - 1)::int as rn
    from public.habits x
    where x.user_id = v_uid and x.archived_at is null
  ) o
  where h.id = o.id and h.position <> o.rn;
  select h.position into v_pos from public.habits h where h.id = p_habit;
  select h.id into v_other
  from public.habits h
  where h.user_id = v_uid and h.archived_at is null
    and h.position = v_pos + case when p_direction = 'up' then -1 else 1 end;
  if v_other is null then
    return false;
  end if;
  update public.habits h
  set position = case when h.id = p_habit then v_pos + case when p_direction = 'up' then -1 else 1 end else v_pos end
  where h.id in (p_habit, v_other);
  return true;
end;
$$;
revoke execute on function public.move_habit(uuid, text) from public, anon;
grant execute on function public.move_habit(uuid, text) to authenticated;

-- ============================================================ 6. no streak / weekly pushes to banned users
-- Same signature and grants as 20261128090000; adds the ban check reminder_candidates already has.
create or replace function public.notification_targets(p_kind text)
returns table (user_id uuid, timezone text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.timezone
  from public.profiles p
  where p.deleted_at is null
    and (
      (p_kind = 'streak_risk' and p.notify_streak_risk)
      or (p_kind = 'weekly_summary' and p.notify_weekly_summary)
    )
    -- a banned account (admin panel) gets no scheduled pushes while the ban lasts
    and not exists (select 1 from auth.users au where au.id = p.id and au.banned_until > pg_catalog.now())
    and (
      exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
      or exists (select 1 from public.device_push_tokens d where d.user_id = p.id)
    )
  order by p.id;
$$;
revoke execute on function public.notification_targets(text) from public, anon, authenticated;
grant execute on function public.notification_targets(text) to service_role;

commit;
