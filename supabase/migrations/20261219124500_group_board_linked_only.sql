-- Local already applied 20261219121500 and 20261219123000. Spec: a member appears on a
-- reto board only after they have a live link with habit_id. Hosted has not applied Task 3.

create or replace function public.group_board(p_group_id uuid)
returns table (
  user_id uuid, username text, display_name text, avatar_path text, avatar_preset smallint,
  role text, joined_on date, counts boolean, done numeric, target numeric,
  reto_id uuid, kind text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := public.groups_actor();
begin
  if public.groups_member_role(v_uid, p_group_id) is null then
    raise exception 'group_not_found';
  end if;
  return query
  select m.user_id, p.username::text, p.display_name, p.avatar_path, p.avatar_preset,
         m.role, m.joined_on, (m.counts_from <= public.groups_week_start(w.ldate)),
         case
           when r.kind = 'marca' then (
             select pg_catalog.count(*)::numeric from public.checkins c
             join public.habits h on h.id = c.habit_id and h.visibility <> 'private'
             where c.habit_id = l.habit_id and c.local_date between public.groups_week_start(w.ldate) and public.groups_week_start(w.ldate) + 6
               and c.local_date >= m.joined_on and c.rejected_at is null
               and (not (case when r.next_effective_from is not null and r.next_effective_from <= w.ldate then r.next_requires_photo else r.requires_photo end)
                    or c.photo_path is not null)
               and (g.archived_at is null or (c.created_at <= g.archived_at and c.local_date <= w.ldate))
           )
           else (
             select coalesce(pg_catalog.sum(e.amount), 0) from public.quantity_entries e
             join public.habits h on h.id = e.habit_id and h.visibility <> 'private'
             where e.habit_id = l.habit_id
               and e.local_date = (pg_catalog.now() at time zone p.timezone)::date
               and e.local_date >= m.joined_on
               and (g.archived_at is null or e.local_date <= w.ldate)
           )
         end,
         case when r.next_effective_from is not null and r.next_effective_from <= w.ldate
              then case when r.kind = 'marca' then r.next_target_per_week else r.next_quantity_target end
              else case when r.kind = 'marca' then r.target_per_week else r.quantity_target end
         end,
         r.id, r.kind
  from public.groups g
  cross join lateral (
    select (coalesce(g.archived_at, pg_catalog.now()) at time zone g.timezone)::date as ldate
  ) w
  join public.group_members m on m.group_id = g.id and m.left_at is null
  join public.profiles p on p.id = m.user_id
  join public.group_retos r on r.group_id = g.id and (
    public.groups_reto_live(r.archived_at)
    or (g.archived_at is not null and (r.archived_at is null or r.archived_at > g.archived_at))
  )
  join public.group_member_retos l on l.member_id = m.id and l.reto_id = r.id
    and l.habit_id is not null
    and (l.is_live or g.archived_at is not null)
  where g.id = p_group_id
  order by r.sort_order, r.created_at, r.id, 9 desc, p.username::text, m.user_id;
end;
$$;

revoke execute on function public.group_board(uuid) from public, anon, authenticated;
grant execute on function public.group_board(uuid) to authenticated;
