-- Permanent habit deletion, for the owner (delete_habit) and for the admin (admin_delete_habit).
--
-- A habit some other person shares is refused with habit_in_use:
--   * any reto (challenges or challenge_items, any status): the reference has no cascade, the
--     rival's history and debts hang off it, and the cron bills ended periods from its check-ins;
--   * a live group membership (group_members.is_live, as habit_group_link reads it).
-- A group membership already left keeps its row: its habit_id is set null by the foreign key.
--
-- Everything else that hangs off the habit is the owner's own and goes with it. Tables without a
-- cascade are deleted explicitly, children first; the rest cascade:
--   explicit: workout_sessions (workout_sets cascade), cardio_entries, reading_entries,
--             watch_entries, goals, personal_challenges, checkin_items, habit_items, checkins
--   cascade:  time_entries, pomodoro_blocks, quantity_entries (habit), group_checkin_rejections (check-in)
-- Proof photo paths (check-ins and step check-ins) are returned so the server removes the objects.

begin;

alter table public.admin_actions drop constraint admin_actions_action_check;
alter table public.admin_actions add constraint admin_actions_action_check
  check (action in ('grant_plus', 'revoke_plus', 'suspend', 'unsuspend', 'delete_habit'));

-- Internal: callers check who may delete; this checks only what may be deleted.
create function public.delete_habit_core(p_id uuid, p_owner uuid)
returns table (user_id uuid, name text, photo_paths text[])
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_name text;
  v_paths text[];
begin
  select h.user_id, h.name into v_user, v_name
  from public.habits h
  where h.id = p_id and (p_owner is null or h.user_id = p_owner)
  for update;
  if not found then
    raise exception 'habit_not_found';
  end if;

  if exists (
    select 1 from public.challenges c where c.creator_habit_id = p_id or c.rival_habit_id = p_id
  ) or exists (
    select 1 from public.challenge_items i where i.creator_habit_id = p_id or i.rival_habit_id = p_id
  ) or exists (
    select 1 from public.group_members m where m.habit_id = p_id and m.is_live
  ) then
    raise exception 'habit_in_use';
  end if;

  select coalesce(array_agg(p.path order by p.path), '{}') into v_paths
  from (
    select c.photo_path as path from public.checkins c where c.habit_id = p_id and c.photo_path is not null
    union
    select ci.photo_path from public.checkin_items ci where ci.habit_id = p_id and ci.photo_path is not null
  ) p;

  delete from public.workout_sessions where habit_id = p_id;
  delete from public.cardio_entries where habit_id = p_id;
  delete from public.reading_entries where habit_id = p_id;
  delete from public.watch_entries where habit_id = p_id;
  delete from public.goals where habit_id = p_id;
  delete from public.personal_challenges where habit_id = p_id;
  delete from public.checkin_items where habit_id = p_id;
  delete from public.habit_items where habit_id = p_id;
  delete from public.checkins where habit_id = p_id;
  delete from public.habits where id = p_id;

  return query select v_user, v_name, v_paths;
end;
$$;

create function public.delete_habit(p_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_paths text[];
begin
  if v_uid is null or not exists (
    select 1 from public.profiles p where p.id = v_uid and p.deleted_at is null
  ) then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select d.photo_paths into v_paths from public.delete_habit_core(p_id, v_uid) d;
  return v_paths;
end;
$$;

create function public.admin_delete_habit(p_id uuid)
returns table (user_id uuid, name text, photo_paths text[])
language sql
security definer
set search_path = ''
as $$
  select d.user_id, d.name, d.photo_paths from public.delete_habit_core(p_id, null) d;
$$;

revoke execute on function public.delete_habit_core(uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function public.delete_habit(uuid) from public, anon;
grant execute on function public.delete_habit(uuid) to authenticated;
revoke execute on function public.admin_delete_habit(uuid) from public, anon, authenticated;
grant execute on function public.admin_delete_habit(uuid) to service_role;

commit;
