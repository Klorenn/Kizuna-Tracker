-- Admin deletion of one check-in (and its proof photos). The habit stays; that day is pending
-- again, so the person has to do it again. Same-day step check-ins and quantity entries go with it.
-- Logs that hang off the check-in cascade. Proof paths are returned so the server removes the objects.

begin;

alter table public.admin_actions drop constraint if exists admin_actions_action_check;
alter table public.admin_actions add constraint admin_actions_action_check
  check (action in (
    'grant_plus', 'revoke_plus', 'suspend', 'unsuspend', 'delete_habit',
    'update_settings', 'set_discoverable', 'set_hidden', 'delete_checkin'
  ));

create function public.admin_delete_checkin(p_id uuid)
returns table (user_id uuid, habit_name text, local_date date, photo_paths text[])
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_habit uuid;
  v_date date;
  v_name text;
  v_paths text[];
begin
  select c.user_id, c.habit_id, c.local_date, coalesce(h.name, 'Hábito')
    into v_user, v_habit, v_date, v_name
  from public.checkins c
  left join public.habits h on h.id = c.habit_id
  where c.id = p_id
  for update of c;
  if not found then
    raise exception 'checkin_not_found';
  end if;

  select coalesce(array_agg(p.path order by p.path), '{}') into v_paths
  from (
    select c.photo_path as path from public.checkins c where c.id = p_id and c.photo_path is not null
    union
    select ci.photo_path
    from public.checkin_items ci
    where ci.habit_id = v_habit and ci.local_date = v_date and ci.photo_path is not null
  ) p;

  delete from public.checkin_items ci
  where ci.habit_id = v_habit and ci.local_date = v_date;

  delete from public.quantity_entries e
  where e.habit_id = v_habit and e.local_date = v_date;

  delete from public.checkins c where c.id = p_id;

  return query select v_user, v_name, v_date, v_paths;
end;
$$;

revoke execute on function public.admin_delete_checkin(uuid) from public, anon, authenticated;
grant execute on function public.admin_delete_checkin(uuid) to service_role;

commit;
