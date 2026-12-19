-- Local already applied 20261219121500, 20261219123000, and 20261219124500.
-- link_group_reto takes profile -> group -> habit -> member and maps unique_violation
-- to habit_in_group. Cantidad wall days use the target that applied on that local_date.
-- Hosted has not applied Task 3.

create or replace function public.link_group_reto(p_reto_id uuid, p_habit_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.groups_actor();
  r public.group_retos;
  g public.groups;
  v_member uuid;
begin
  select x.* into r from public.group_retos x where x.id = p_reto_id;
  if r.id is null or public.groups_member_role(v_uid, r.group_id) is null then
    raise exception 'group_not_found';
  end if;
  -- lock order: profile -> group -> habit -> member
  perform 1 from public.profiles p where p.id = v_uid and p.deleted_at is null for no key update;
  select x.* into g from public.groups x where x.id = r.group_id for update;
  if public.groups_member_role(v_uid, g.id) is null then
    raise exception 'group_not_found';
  end if;
  if g.archived_at is not null then
    raise exception 'group_archived';
  end if;
  select x.* into r from public.group_retos x where x.id = p_reto_id;
  if r.id is null or not public.groups_reto_live(r.archived_at) then
    raise exception 'group_not_found';
  end if;
  perform public.groups_check_reto_habit(v_uid, p_habit_id, r);
  select m.id into v_member from public.group_members m
  where m.group_id = g.id and m.user_id = v_uid and m.left_at is null
  for update;
  if v_member is null then
    raise exception 'group_not_found';
  end if;
  if exists (select 1 from public.group_member_retos l where l.member_id = v_member and l.reto_id = r.id and l.is_live and l.habit_id is not null) then
    raise exception 'habit_in_group';
  end if;
  begin
    update public.group_member_retos l
    set habit_id = p_habit_id, is_live = true
    where l.member_id = v_member and l.reto_id = r.id;
    if not found then
      insert into public.group_member_retos (member_id, reto_id, habit_id, is_live)
      values (v_member, r.id, p_habit_id, true);
    end if;
    update public.group_members m
    set habit_id = coalesce(m.habit_id, p_habit_id)
    where m.id = v_member;
  exception when unique_violation then
    raise exception 'habit_in_group';
  end;
end;
$$;

create or replace function public.group_wall(
  p_group_id uuid, p_before timestamptz default null, p_before_id uuid default null, p_limit integer default 20
)
returns table (
  checkin_id uuid, user_id uuid, username text, display_name text, avatar_path text, avatar_preset smallint,
  local_date date, photo_path text, created_at timestamptz,
  reto_id uuid, kind text, amount numeric, unit text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := public.groups_actor();
  v_limit integer := greatest(1, least(50, coalesce(p_limit, 20)));
begin
  if public.groups_member_role(v_uid, p_group_id) is null then
    raise exception 'group_not_found';
  end if;
  return query
  with g as (
    select x.* from public.groups x where x.id = p_group_id
  ),
  marca as (
    select c.id as checkin_id, m.user_id, p.username::text as username, p.display_name, p.avatar_path, p.avatar_preset,
           c.local_date, c.photo_path, c.created_at, r.id as reto_id, r.kind, null::numeric as amount, null::text as unit
    from g
    join public.group_members m on m.group_id = g.id and m.left_at is null
    join public.group_retos r on r.group_id = g.id and r.kind = 'marca' and (
      public.groups_reto_live(r.archived_at)
      or (g.archived_at is not null and (r.archived_at is null or r.archived_at > g.archived_at))
    )
    join public.group_member_retos l on l.member_id = m.id and l.reto_id = r.id and l.habit_id is not null
    join public.habits hb on hb.id = l.habit_id and hb.visibility <> 'private'
    join public.profiles p on p.id = m.user_id
    join public.checkins c on c.habit_id = l.habit_id and c.local_date >= m.joined_on and c.rejected_at is null
      and (g.archived_at is null
           or (c.created_at <= g.archived_at and c.local_date <= (g.archived_at at time zone g.timezone)::date))
  ),
  cantidad as (
    select (pg_catalog.md5(m.id::text || r.id::text || d.local_date::text))::uuid as checkin_id,
           m.user_id, p.username::text, p.display_name, p.avatar_path, p.avatar_preset,
           d.local_date, null::text as photo_path, d.created_at, r.id, r.kind, d.amount,
           case when r.next_effective_from is not null and r.next_effective_from <= (coalesce(g.archived_at, pg_catalog.now()) at time zone g.timezone)::date
                then r.next_quantity_unit else r.quantity_unit end
    from g
    join public.group_members m on m.group_id = g.id and m.left_at is null
    join public.group_retos r on r.group_id = g.id and r.kind = 'cantidad' and (
      public.groups_reto_live(r.archived_at)
      or (g.archived_at is not null and (r.archived_at is null or r.archived_at > g.archived_at))
    )
    join public.group_member_retos l on l.member_id = m.id and l.reto_id = r.id and l.habit_id is not null
    join public.habits hb on hb.id = l.habit_id and hb.visibility <> 'private'
    join public.profiles p on p.id = m.user_id
    join lateral (
      select e.local_date, pg_catalog.sum(e.amount) as amount, pg_catalog.max(e.created_at) as created_at
      from public.quantity_entries e
      where e.habit_id = l.habit_id and e.local_date >= m.joined_on
        and (g.archived_at is null or e.local_date <= (g.archived_at at time zone g.timezone)::date)
      group by e.local_date
      having pg_catalog.sum(e.amount) >= public.groups_cantidad_target_on(r, e.local_date)
    ) d on true
  ),
  all_rows as (
    select * from marca
    union all
    select * from cantidad
  )
  select a.checkin_id, a.user_id, a.username, a.display_name, a.avatar_path, a.avatar_preset,
         a.local_date, a.photo_path, a.created_at, a.reto_id, a.kind, a.amount, a.unit
  from all_rows a
  where (p_before is null or a.created_at < p_before
         or (p_before_id is not null and a.created_at = p_before and a.checkin_id < p_before_id))
  order by a.created_at desc, a.checkin_id desc
  limit v_limit;
end;
$$;

revoke execute on function public.link_group_reto(uuid, uuid), public.group_wall(uuid, timestamptz, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.link_group_reto(uuid, uuid), public.group_wall(uuid, timestamptz, uuid, integer)
  to authenticated;
