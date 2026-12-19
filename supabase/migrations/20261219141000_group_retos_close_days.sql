-- Local already applied 20261219140000. Count each cantidad day once when a member
-- leaves and comes back in the same week. Hosted is not migrated here.

create or replace function public.groups_close_week(p_group_id uuid, p_week date, p_now timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.groups;
  v_from timestamptz;
  v_to timestamptz;
  v_counted int;
  v_complied int;
  v_rows int;
  v_fine uuid;
  v_fine_amount int;
  v_name text;
  v_target int;
  v_photo boolean;
  v_had_week_reto boolean;
begin
  select x.* into g from public.groups x where x.id = p_group_id;
  perform public.groups_ensure_retos(g.id);
  v_from := p_week::timestamp at time zone g.timezone;
  v_to := (p_week + 7)::timestamp at time zone g.timezone;
  v_fine := public.groups_fine_for_week(g.id, p_week);

  select exists (
    select 1 from public.group_retos r
    where r.group_id = g.id and r.created_at < v_to
      and (r.archived_at is null or r.archived_at >= v_to)
  ) into v_had_week_reto;

  insert into public.group_week_retos (
    group_id, week_start, reto_id, kind, name, icon, target_per_week, requires_photo,
    quantity_unit, quantity_target, sort_order
  )
  select g.id, p_week, r.id, r.kind, r.name, r.icon, r.target_per_week, r.requires_photo,
         r.quantity_unit, r.quantity_target, r.sort_order
  from public.group_retos r
  where r.group_id = g.id
    and (r.archived_at is null or r.archived_at >= v_to)
    and (r.created_at < v_to or not v_had_week_reto)
  on conflict do nothing;

  with mm as (
    select m.id as member_id, m.user_id, m.habit_id, m.joined_on, m.joined_at, m.left_at, m.left_reason, m.counts_from,
           case when m.left_at is not null and m.left_at < v_to then (m.left_at at time zone g.timezone)::date end as left_on
    from public.group_members m
    where m.group_id = g.id and m.joined_at < v_to and (m.left_at is null or m.left_at > v_from)
  ),
  cand as (
    select distinct on (mm.user_id) mm.user_id,
           (mm.left_at is null or mm.left_at >= v_to)
             and not exists (select 1 from mm x where x.user_id = mm.user_id and x.left_reason in ('removed', 'account_deleted')) as counted
    from mm
    where mm.counts_from <= p_week
    order by mm.user_id, mm.joined_at desc
  ),
  retos as (
    select w.* from public.group_week_retos w
    where w.group_id = g.id and w.week_start = p_week
  ),
  linked as (
    select cand.user_id, retos.reto_id, retos.kind, retos.target_per_week, retos.requires_photo, retos.quantity_target,
           exists (
             select 1 from mm
             join public.group_member_retos l on l.member_id = mm.member_id and l.reto_id = retos.reto_id
             where mm.user_id = cand.user_id and l.habit_id is not null
           ) as linked
    from cand
    cross join retos
  ),
  marca_done as (
    select linked.user_id, linked.reto_id, pg_catalog.count(distinct c.local_date)::int as done
    from linked
    join mm on mm.user_id = linked.user_id
    join public.group_member_retos l on l.member_id = mm.member_id and l.reto_id = linked.reto_id and l.habit_id is not null
    left join public.checkins c
      on c.habit_id = l.habit_id and c.local_date between p_week and p_week + 6 and c.local_date >= mm.joined_on
     and (mm.left_on is null or c.local_date <= mm.left_on)
     and c.rejected_at is null and (not linked.requires_photo or c.photo_path is not null)
    where linked.kind = 'marca' and linked.linked
    group by linked.user_id, linked.reto_id
  ),
  cantidad_days as (
    select linked.user_id, linked.reto_id, d.day,
           coalesce((
             select pg_catalog.sum(e.amount)
             from mm
             join public.group_member_retos l on l.member_id = mm.member_id and l.reto_id = linked.reto_id and l.habit_id is not null
             join public.quantity_entries e on e.habit_id = l.habit_id and e.local_date = d.day
             where mm.user_id = linked.user_id and d.day >= mm.joined_on
               and (mm.left_on is null or d.day <= mm.left_on)
           ), 0) as amount,
           public.groups_cantidad_target_on(r, d.day) as day_target
    from linked
    join public.group_retos r on r.id = linked.reto_id
    join mm on mm.user_id = linked.user_id
    join lateral (
      select gs::date as day
      from pg_catalog.generate_series(
        greatest(p_week, mm.joined_on),
        least(p_week + 6, coalesce(mm.left_on, p_week + 6)),
        interval '1 day'
      ) gs
    ) d on true
    where linked.kind = 'cantidad' and linked.linked
  ),
  cantidad_done as (
    select user_id, reto_id,
           pg_catalog.count(distinct day) filter (where amount >= day_target)::int as done,
           pg_catalog.count(distinct day)::int as target
    from cantidad_days
    group by user_id, reto_id
  ),
  reto_res as (
    select linked.user_id, linked.reto_id, linked.linked, linked.kind,
           case
             when not linked.linked then 0
             when linked.kind = 'marca' then coalesce(marca_done.done, 0)
             else coalesce(cantidad_done.done, 0)
           end as done,
           case
             when not linked.linked then 0
             when linked.kind = 'marca' then linked.target_per_week
             else coalesce(cantidad_done.target, 0)
           end as target,
           case
             when not linked.linked then false
             when linked.kind = 'marca' then coalesce(marca_done.done, 0) >= linked.target_per_week
             else coalesce(cantidad_done.done, 0) >= coalesce(cantidad_done.target, 0)
                  and coalesce(cantidad_done.target, 0) > 0
           end as complied
    from linked
    left join marca_done on marca_done.user_id = linked.user_id and marca_done.reto_id = linked.reto_id
    left join cantidad_done on cantidad_done.user_id = linked.user_id and cantidad_done.reto_id = linked.reto_id
  ),
  ins_reto as (
    insert into public.group_week_reto_results (group_id, week_start, user_id, reto_id, linked, done, target, complied)
    select g.id, p_week, reto_res.user_id, reto_res.reto_id, reto_res.linked, reto_res.done, reto_res.target, reto_res.complied
    from reto_res
    on conflict do nothing
    returning user_id
  ),
  member_res as (
    select cand.user_id, cand.counted,
           case
             when (select pg_catalog.count(*) from retos) = 1 and (select kind from retos limit 1) = 'marca' then
               coalesce((select rr.done from reto_res rr where rr.user_id = cand.user_id limit 1), 0)
             when (select pg_catalog.count(*) from retos) = 1 then
               coalesce((select rr.done from reto_res rr where rr.user_id = cand.user_id limit 1), 0)
             else coalesce((select pg_catalog.count(*)::int from reto_res rr where rr.user_id = cand.user_id and rr.linked and rr.complied), 0)
           end as done,
           case
             when (select pg_catalog.count(*) from retos) = 1 and (select kind from retos limit 1) = 'marca' then
               coalesce((select rr.target from reto_res rr where rr.user_id = cand.user_id limit 1), g.target_per_week)
             when (select pg_catalog.count(*) from retos) = 1 then
               coalesce((select rr.target from reto_res rr where rr.user_id = cand.user_id limit 1), 7)
             else coalesce((select pg_catalog.count(*)::int from reto_res rr where rr.user_id = cand.user_id and rr.linked), 0)
           end as target,
           not exists (
             select 1 from reto_res rr
             where rr.user_id = cand.user_id and rr.linked and not rr.complied
           ) as complied
    from cand
  ),
  ins as (
    insert into public.group_week_results (group_id, week_start, user_id, done, target, complied, counted, bound)
    select g.id, p_week, member_res.user_id, member_res.done, member_res.target, member_res.complied, member_res.counted,
           v_fine is not null and exists (select 1 from public.group_fine_members b
                                          where b.fine_id = v_fine and b.user_id = member_res.user_id and b.bound_from <= p_week
                                            and (b.bound_until is null or b.bound_until > p_week))
    from member_res
    on conflict do nothing
    returning counted, complied
  )
  select (pg_catalog.count(*) filter (where ins.counted))::int,
         (pg_catalog.count(*) filter (where ins.counted and ins.complied))::int
    into v_counted, v_complied from ins;

  select coalesce(w.name, g.commitment_name),
         coalesce(w.target_per_week, case when w.kind = 'cantidad' then 7 else g.target_per_week end),
         coalesce(w.requires_photo, g.requires_photo)
    into v_name, v_target, v_photo
  from public.group_week_retos w
  where w.group_id = g.id and w.week_start = p_week
  order by w.sort_order, w.reto_id
  limit 1;
  if v_name is null then
    v_name := g.commitment_name;
    v_target := g.target_per_week;
    v_photo := g.requires_photo;
  end if;

  v_fine_amount := (select f.amount from public.group_fines f where f.id = v_fine);
  insert into public.group_weeks (group_id, week_start, closed_at, commitment_name, target_per_week, requires_photo,
                                  members_counted, members_complied, fine_id, fine_amount)
  values (g.id, p_week, p_now, v_name, v_target, v_photo, v_counted, v_complied, v_fine, v_fine_amount)
  on conflict do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 1 then
    insert into public.notifications (user_id, type, payload)
    select r.user_id, 'group_week_closed',
           pg_catalog.jsonb_build_object('group_id', g.id, 'group_name', g.name, 'week_start', p_week,
                                         'complied', r.complied, 'members_complied', v_complied, 'members_counted', v_counted)
    from public.group_week_results r
    join public.group_members m on m.group_id = r.group_id and m.user_id = r.user_id and m.left_at is null
    join public.profiles p on p.id = r.user_id and p.deleted_at is null
    where r.group_id = g.id and r.week_start = p_week and r.counted;
  end if;

  select w.fine_id, w.fine_amount into v_fine, v_fine_amount
  from public.group_weeks w where w.group_id = g.id and w.week_start = p_week;
  if v_fine is not null then
    with d as (
      insert into public.group_fund_debts (group_id, fine_id, week_start, debtor_id, amount)
      select g.id, v_fine, p_week, r.user_id, v_fine_amount
      from public.group_week_results r
      join public.profiles p on p.id = r.user_id and p.deleted_at is null
      where r.group_id = g.id and r.week_start = p_week and r.bound
        and (
          not r.complied
          or exists (
            select 1 from public.group_week_reto_results x
            where x.group_id = r.group_id and x.week_start = r.week_start and x.user_id = r.user_id and not x.linked
          )
        )
      on conflict (group_id, week_start, debtor_id) do nothing
      returning debtor_id, amount
    )
    insert into public.notifications (user_id, type, payload)
    select d.debtor_id, 'group_fund_debt',
           pg_catalog.jsonb_build_object('group_id', g.id, 'group_name', g.name, 'week_start', p_week, 'amount', d.amount)
    from d;
  end if;
end;
$$;

revoke execute on function public.groups_close_week(uuid, date, timestamptz) from public, anon, authenticated;
