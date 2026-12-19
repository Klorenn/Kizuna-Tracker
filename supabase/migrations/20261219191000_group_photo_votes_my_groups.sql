-- Local already applied 20261219190000. my_groups cannot pass the live CTE row
-- to helpers that take public.group_retos: that row has extra columns.
-- Fresh apply already has this body in 20261219190000. Hosted is not migrated here.

drop function if exists public.my_groups();
create function public.my_groups()
returns table (
  id uuid, name text, icon text, color text, role text, member_count integer,
  commitment_name text, commitment_icon text, target_per_week integer, requires_photo boolean,
  my_done integer, my_counts boolean, complied_count integer, counted_count integer, streak integer, archived boolean,
  my_habit_id uuid, my_habit_ids uuid[], retos jsonb, al_dia_count integer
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
  return query
  with mine as (
    select x.id, x.name, x.icon, x.color, x.archived_at, x.timezone,
           (coalesce(x.archived_at, pg_catalog.now()) at time zone x.timezone)::date as ldate
    from public.groups x
    where x.id in (select m.group_id from public.group_members m where m.user_id = v_uid and m.left_at is null)
  ),
  live as (
    select r.*, mine.ldate, mine.archived_at as g_archived, mine.timezone,
           public.groups_week_start(mine.ldate) as wk
    from public.group_retos r
    join mine on mine.id = r.group_id
    where public.groups_reto_live(r.archived_at)
       or (mine.archived_at is not null and (r.archived_at is null or r.archived_at > mine.archived_at))
  ),
  first_reto as (
    select distinct on (live.group_id) live.*
    from live
    order by live.group_id, case when live.kind = 'marca' then 0 else 1 end, live.sort_order, live.created_at, live.id
  ),
  links as (
    select m.group_id, m.user_id, m.role, m.habit_id as member_habit, m.counts_from, m.joined_on, m.left_at,
           r.id as reto_id, r.kind, r.wk, r.ldate, r.g_archived,
           l.habit_id,
           case when r.next_effective_from is not null and r.next_effective_from <= r.ldate
                then case when r.kind = 'marca' then r.next_target_per_week else r.next_quantity_target end
                else case when r.kind = 'marca' then r.target_per_week else r.quantity_target end
           end as target,
           case when r.kind <> 'marca' then false
                when r.next_effective_from is not null and r.next_effective_from <= r.ldate then coalesce(r.next_requires_photo, r.requires_photo)
                else r.requires_photo end as photo,
           case when r.next_effective_from is not null and r.next_effective_from <= r.ldate
                then coalesce(r.next_approvals_needed, r.approvals_needed)
                else r.approvals_needed end as approvals
    from public.group_members m
    join live r on r.group_id = m.group_id
    left join public.group_member_retos l on l.member_id = m.id and l.reto_id = r.id
    where m.left_at is null
  ),
  progress as (
    select links.group_id, links.user_id, links.role, links.member_habit, links.counts_from, links.reto_id, links.kind,
           links.target, links.wk,
           case
             when links.habit_id is null then 0
             when links.kind = 'marca' then (
               select pg_catalog.count(*)::numeric from public.checkins c
               join public.habits h on h.id = c.habit_id and h.visibility <> 'private'
               where c.habit_id = links.habit_id and c.local_date between links.wk and links.wk + 6
                 and c.local_date >= links.joined_on
                 and public.groups_marca_checkin_counts(c, links.photo, links.approvals)
                 and (links.g_archived is null or (c.created_at <= links.g_archived and c.local_date <= links.ldate))
             )
             else (
               select coalesce(pg_catalog.sum(e.amount), 0) from public.quantity_entries e
               join public.habits h on h.id = e.habit_id and h.visibility <> 'private'
               join public.profiles p on p.id = links.user_id
               where e.habit_id = links.habit_id
                 and e.local_date = (pg_catalog.now() at time zone p.timezone)::date
                 and e.local_date >= links.joined_on
                 and (links.g_archived is null or e.local_date <= links.ldate)
             )
           end as done
    from links
  ),
  member_al as (
    select progress.group_id, progress.user_id, progress.counts_from, progress.wk,
           coalesce(pg_catalog.bool_and(progress.done >= progress.target) filter (where progress.habit_ok), true) as al_dia
    from (
      select p.*, (l.habit_id is not null) as habit_ok
      from progress p
      join links l on l.group_id = p.group_id and l.user_id = p.user_id and l.reto_id = p.reto_id
    ) progress
    group by progress.group_id, progress.user_id, progress.counts_from, progress.wk
  ),
  agg as (
    select m.group_id,
           pg_catalog.count(*)::int as member_count,
           (pg_catalog.count(*) filter (where m.counts_from <= public.groups_week_start(mine.ldate)))::int as counted,
           (pg_catalog.count(*) filter (where m.counts_from <= public.groups_week_start(mine.ldate) and m.al_dia))::int as al_dia
    from member_al m
    join mine on mine.id = m.group_id
    group by m.group_id
  ),
  st as (
    select s.group_id, coalesce(pg_catalog.min(s.rn) filter (where not s.ok) - 1, pg_catalog.count(*))::int as streak
    from (
      select w.group_id, (w.members_complied * 2 >= w.members_counted) as ok,
             pg_catalog.row_number() over (partition by w.group_id order by w.week_start desc) as rn
      from public.group_weeks w
      where w.members_counted > 0 and w.group_id in (select mine.id from mine)
    ) s group by s.group_id
  )
  select mine.id, mine.name, mine.icon, mine.color, me.role, agg.member_count,
         case when fr.next_effective_from is not null and fr.next_effective_from <= mine.ldate then fr.next_name else fr.name end,
         case when fr.next_effective_from is not null and fr.next_effective_from <= mine.ldate then fr.next_icon else fr.icon end,
         coalesce(case when fr.next_effective_from is not null and fr.next_effective_from <= mine.ldate then fr.next_target_per_week else fr.target_per_week end, 7),
         case when fr.kind = 'marca' then
           case when fr.next_effective_from is not null and fr.next_effective_from <= mine.ldate then fr.next_requires_photo else fr.requires_photo end
         else false end,
         coalesce((select pg_catalog.trunc(p.done)::int from progress p
                   where p.group_id = mine.id and p.user_id = v_uid and p.reto_id = fr.id), 0),
         (me.counts_from <= public.groups_week_start(mine.ldate)),
         agg.al_dia, agg.counted, coalesce(st.streak, 0), (mine.archived_at is not null),
         (select l.habit_id from public.group_member_retos l
            join public.group_members mm on mm.id = l.member_id
            join public.group_retos rr on rr.id = l.reto_id
           where mm.group_id = mine.id and mm.user_id = v_uid and mm.left_at is null and l.habit_id is not null
             and (
               public.groups_reto_live(rr.archived_at)
               or (mine.archived_at is not null and (rr.archived_at is null or rr.archived_at > mine.archived_at))
             )
           order by rr.sort_order, rr.created_at, rr.id
           limit 1),
         coalesce((
           select pg_catalog.array_agg(l.habit_id order by rr.sort_order, rr.created_at, rr.id)
           from public.group_member_retos l
           join public.group_members mm on mm.id = l.member_id
           join public.group_retos rr on rr.id = l.reto_id
           where mm.group_id = mine.id and mm.user_id = v_uid and mm.left_at is null and l.habit_id is not null
             and (
               public.groups_reto_live(rr.archived_at)
               or (mine.archived_at is not null and (rr.archived_at is null or rr.archived_at > mine.archived_at))
             )
         ), '{}'::uuid[]),
         coalesce((
           select pg_catalog.jsonb_agg(public.groups_reto_json(rr, mine.ldate) order by rr.sort_order, rr.created_at, rr.id)
           from public.group_retos rr
           where rr.group_id = mine.id and (
             public.groups_reto_live(rr.archived_at)
             or (mine.archived_at is not null and (rr.archived_at is null or rr.archived_at > mine.archived_at))
           )
         ), '[]'::jsonb),
         agg.al_dia
  from mine
  join agg on agg.group_id = mine.id
  join public.group_members me on me.group_id = mine.id and me.user_id = v_uid and me.left_at is null
  left join first_reto fr on fr.group_id = mine.id
  left join st on st.group_id = mine.id
  order by (mine.archived_at is not null), mine.name, mine.id;
end;
$$;

revoke execute on function public.my_groups() from public, anon, authenticated;
grant execute on function public.my_groups() to authenticated;
