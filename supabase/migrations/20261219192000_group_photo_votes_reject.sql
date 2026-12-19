-- Local already applied 20261219190000 and 20261219191000.
-- Photo O/X replaces admin reject as the way a group photo stops counting
-- or disappears from the wall. Wall approvals_needed and photo_counts use
-- each check-in's local_date. After apply, groups_reto_photo_needed and
-- groups_reto_approvals read group_reto_photo_rules for that date.
-- Fresh apply already has these bodies in 20261219190000. Hosted is not migrated here.

drop function if exists public.group_wall(uuid, timestamptz, uuid, integer);
create function public.group_wall(
  p_group_id uuid, p_before timestamptz default null, p_before_id uuid default null, p_limit integer default 20
)
returns table (
  checkin_id uuid, user_id uuid, username text, display_name text, avatar_path text, avatar_preset smallint,
  local_date date, photo_path text, created_at timestamptz,
  reto_id uuid, kind text, amount numeric, unit text,
  o_count integer, x_count integer, my_vote text, approvals_needed integer, photo_counts boolean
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
           c.local_date, c.photo_path, c.created_at, r.id as reto_id, r.kind, null::numeric as amount, null::text as unit,
           public.groups_photo_o_count(c.id) as o_count,
           public.groups_photo_x_count(c.id) as x_count,
           (select v.vote from public.group_photo_votes v where v.checkin_id = c.id and v.voter_id = v_uid) as my_vote,
           public.groups_reto_approvals(r, c.local_date) as approvals_needed,
           public.groups_marca_checkin_counts(
             c,
             public.groups_reto_photo_needed(r, c.local_date),
             public.groups_reto_approvals(r, c.local_date)
           ) as photo_counts
    from g
    join public.group_members m on m.group_id = g.id and m.left_at is null
    join public.group_retos r on r.group_id = g.id and r.kind = 'marca' and (
      public.groups_reto_live(r.archived_at)
      or (g.archived_at is not null and (r.archived_at is null or r.archived_at > g.archived_at))
    )
    join public.group_member_retos l on l.member_id = m.id and l.reto_id = r.id and l.habit_id is not null
    join public.habits hb on hb.id = l.habit_id and hb.visibility <> 'private'
    join public.profiles p on p.id = m.user_id
    join public.checkins c on c.habit_id = l.habit_id and c.local_date >= m.joined_on
      and (c.rejected_at is null or public.groups_reto_photo_needed(r, c.local_date))
      and (g.archived_at is null
           or (c.created_at <= g.archived_at and c.local_date <= (g.archived_at at time zone g.timezone)::date))
  ),
  cantidad as (
    select (pg_catalog.md5(m.id::text || r.id::text || d.local_date::text))::uuid as checkin_id,
           m.user_id, p.username::text, p.display_name, p.avatar_path, p.avatar_preset,
           d.local_date, null::text as photo_path, d.created_at, r.id, r.kind, d.amount,
           case when r.next_effective_from is not null and r.next_effective_from <= (coalesce(g.archived_at, pg_catalog.now()) at time zone g.timezone)::date
                then r.next_quantity_unit else r.quantity_unit end,
           0, 0, null::text, null::integer, true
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
         a.local_date, a.photo_path, a.created_at, a.reto_id, a.kind, a.amount, a.unit,
         a.o_count, a.x_count, a.my_vote, a.approvals_needed, a.photo_counts
  from all_rows a
  where (p_before is null or a.created_at < p_before
         or (p_before_id is not null and a.created_at = p_before and a.checkin_id < p_before_id))
  order by a.created_at desc, a.checkin_id desc
  limit v_limit;
end;
$$;

revoke execute on function public.group_wall(uuid, timestamptz, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.group_wall(uuid, timestamptz, uuid, integer)
  to authenticated;

create or replace function public.group_proof_readable(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null or p_name is null
     or p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$' then
    return false;
  end if;
  v_id := ((pg_catalog.regexp_match(p_name, '^[^/]+/([^/]+)\.jpg$'))[1])::uuid;
  return exists (
    select 1
    from public.checkins c
    join public.group_member_retos ol on ol.habit_id = c.habit_id and ol.is_live
    join public.group_retos r on r.id = ol.reto_id and r.kind = 'marca'
    join public.group_members om on om.id = ol.member_id and om.user_id = c.user_id and om.is_live
    join public.groups g on g.id = om.group_id and g.archived_at is null
    join public.habits hb on hb.id = c.habit_id and hb.visibility <> 'private'
    join public.group_members me on me.group_id = om.group_id and me.user_id = v_uid and me.is_live
    where c.id = v_id and c.photo_path = p_name and c.local_date >= om.joined_on
      and (c.rejected_at is null or public.groups_reto_photo_needed(r, c.local_date))
  ) or exists (
    select 1
    from public.group_checkin_rejections rj
    join public.checkins c on c.id = rj.checkin_id
    join public.groups g on g.id = rj.group_id and g.archived_at is null
    join public.habits hb on hb.id = c.habit_id and hb.visibility <> 'private'
    join public.group_members me on me.group_id = rj.group_id and me.user_id = v_uid and me.role = 'admin' and me.left_at is null and me.is_live
    join public.group_members om on om.group_id = rj.group_id and om.user_id = c.user_id and om.left_at is null
    join public.group_member_retos ol on ol.member_id = om.id and ol.habit_id = c.habit_id
    join public.group_retos r on r.id = ol.reto_id and r.kind = 'marca'
    where rj.checkin_id = v_id and c.photo_path = p_name and c.rejected_at is not null and c.local_date >= om.joined_on
      and not exists (select 1 from public.group_weeks w
                      where w.group_id = rj.group_id and w.week_start = public.groups_week_start(c.local_date))
  );
end;
$$;

revoke execute on function public.group_proof_readable(text) from public, anon, authenticated;
grant execute on function public.group_proof_readable(text) to authenticated;
