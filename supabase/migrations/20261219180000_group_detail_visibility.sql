-- Task 10: a member read of group_detail returns visibility so an admin can switch
-- Privado | Público. Additive after already-applied 20261219170000. Does not rewrite
-- that file. Non-members still get group_not_found.

drop function if exists public.group_detail(uuid);
create function public.group_detail(p_group_id uuid)
returns table (
  id uuid, name text, icon text, color text, description text,
  commitment_name text, commitment_icon text, target_per_week integer, requires_photo boolean,
  next_commitment_name text, next_commitment_icon text, next_target_per_week integer, next_requires_photo boolean,
  next_effective_from date, timezone text, archived_at timestamptz,
  my_role text, my_habit_id uuid, streak integer, member_count integer,
  retos jsonb, pending_links jsonb, visibility text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := public.groups_actor();
  v_today date;
begin
  if public.groups_member_role(v_uid, p_group_id) is null then
    raise exception 'group_not_found';
  end if;
  select (coalesce(g.archived_at, pg_catalog.now()) at time zone g.timezone)::date into v_today
  from public.groups g where g.id = p_group_id;
  return query
  select g.id, g.name, g.icon, g.color, g.description,
         case when fr.id is null then g.commitment_name
              when fr.next_effective_from is not null and fr.next_effective_from <= v_today then fr.next_name else fr.name end,
         case when fr.id is null then g.commitment_icon
              when fr.next_effective_from is not null and fr.next_effective_from <= v_today then fr.next_icon else fr.icon end,
         case when fr.id is null then g.target_per_week
              else coalesce(case when fr.next_effective_from is not null and fr.next_effective_from <= v_today then fr.next_target_per_week else fr.target_per_week end, 7) end,
         case when fr.id is null then g.requires_photo
              when fr.kind = 'marca' then case when fr.next_effective_from is not null and fr.next_effective_from <= v_today then fr.next_requires_photo else fr.requires_photo end
              else false end,
         case when fr.id is null then case when g.next_effective_from is not null and g.next_effective_from <= v_today then null else g.next_commitment_name end
              when fr.next_effective_from is not null and fr.next_effective_from <= v_today then null else fr.next_name end,
         case when fr.id is null then case when g.next_effective_from is not null and g.next_effective_from <= v_today then null else g.next_commitment_icon end
              when fr.next_effective_from is not null and fr.next_effective_from <= v_today then null else fr.next_icon end,
         case when fr.id is null then case when g.next_effective_from is not null and g.next_effective_from <= v_today then null else g.next_target_per_week end
              when fr.next_effective_from is not null and fr.next_effective_from <= v_today then null else fr.next_target_per_week end,
         case when fr.id is null then case when g.next_effective_from is not null and g.next_effective_from <= v_today then null else g.next_requires_photo end
              when fr.next_effective_from is not null and fr.next_effective_from <= v_today then null else fr.next_requires_photo end,
         case when fr.id is null then case when g.next_effective_from is not null and g.next_effective_from <= v_today then null else g.next_effective_from end
              when fr.next_effective_from is not null and fr.next_effective_from <= v_today then null else fr.next_effective_from end,
         g.timezone, g.archived_at,
         me.role,
         (select l.habit_id from public.group_member_retos l
            join public.group_retos rr on rr.id = l.reto_id
           where l.member_id = me.id and l.habit_id is not null
           order by rr.sort_order, rr.created_at, rr.id limit 1),
         public.groups_streak(g.id),
         (select pg_catalog.count(*)::int from public.group_members m where m.group_id = g.id and m.left_at is null),
         coalesce((
           select pg_catalog.jsonb_agg(public.groups_reto_json(rr, v_today) order by rr.sort_order, rr.created_at, rr.id)
           from public.group_retos rr
           where rr.group_id = g.id and (
             public.groups_reto_live(rr.archived_at)
             or (g.archived_at is not null and (rr.archived_at is null or rr.archived_at > g.archived_at))
           )
         ), '[]'::jsonb),
         coalesce((
           select pg_catalog.jsonb_agg(rr.id order by rr.sort_order, rr.created_at, rr.id)
           from public.group_retos rr
           where rr.group_id = g.id and public.groups_reto_live(rr.archived_at)
             and not exists (
               select 1 from public.group_member_retos l
               where l.member_id = me.id and l.reto_id = rr.id and l.habit_id is not null
             )
         ), '[]'::jsonb),
         g.visibility
  from public.groups g
  join public.group_members me on me.group_id = g.id and me.user_id = v_uid and me.left_at is null
  left join lateral (
    select r.* from public.group_retos r
    where r.group_id = g.id and (
      public.groups_reto_live(r.archived_at)
      or (g.archived_at is not null and (r.archived_at is null or r.archived_at > g.archived_at))
    )
    order by case when r.kind = 'marca' then 0 else 1 end, r.sort_order, r.created_at, r.id
    limit 1
  ) fr on true
  where g.id = p_group_id;
end;
$$;

revoke execute on function public.group_detail(uuid) from public, anon, authenticated;
grant execute on function public.group_detail(uuid) to authenticated;
