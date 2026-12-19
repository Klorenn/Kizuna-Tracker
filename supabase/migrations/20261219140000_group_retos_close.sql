-- Week close, streak and fine for several group retos (Task 4).
-- Timestamp sorts after already-applied 20261219131500. Hosted is not migrated here.
-- Photo retos still count an uploaded, non-rejected photo until Task 12 adds O/X tables.

-- ================================================================== 1. closed-week snapshots
create table public.group_week_retos (
  group_id uuid not null references public.groups (id),
  week_start date not null,
  reto_id uuid not null references public.group_retos (id),
  kind text not null,
  name text not null,
  icon text not null,
  target_per_week int,
  requires_photo boolean not null,
  quantity_unit text,
  quantity_target numeric(10, 2),
  sort_order int not null default 0,
  primary key (group_id, week_start, reto_id)
);
create table public.group_week_reto_results (
  group_id uuid not null references public.groups (id),
  week_start date not null,
  user_id uuid not null references public.profiles (id),
  reto_id uuid not null references public.group_retos (id),
  linked boolean not null,
  done int not null,
  target int not null,
  complied boolean not null,
  primary key (group_id, week_start, user_id, reto_id)
);
alter table public.group_week_retos enable row level security;
alter table public.group_week_reto_results enable row level security;
revoke all on public.group_week_retos, public.group_week_reto_results from public, anon, authenticated;
create trigger group_week_retos_forbid_deleted_actor before insert or update or delete on public.group_week_retos
  for each statement execute function public.forbid_deleted_actor();
create trigger group_week_reto_results_forbid_deleted_actor before insert or update or delete on public.group_week_reto_results
  for each statement execute function public.forbid_deleted_actor();

-- Old-shaped groups (direct inserts in existing fine tests) still close: copy the commitment
-- into one marca reto and the membership habit into that reto's link.
create function public.groups_ensure_retos(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.group_retos (
    group_id, kind, name, icon, target_per_week, requires_photo, approvals_needed,
    next_name, next_icon, next_target_per_week, next_requires_photo, next_approvals_needed,
    next_effective_from, sort_order
  )
  select g.id, 'marca', g.commitment_name, g.commitment_icon, g.target_per_week, g.requires_photo, 1,
         g.next_commitment_name, g.next_commitment_icon, g.next_target_per_week, g.next_requires_photo,
         case when g.next_commitment_name is not null then 1 end,
         g.next_effective_from, 0
  from public.groups g
  where g.id = p_group_id
    and not exists (select 1 from public.group_retos r where r.group_id = g.id);

  insert into public.group_member_retos (member_id, reto_id, habit_id, is_live)
  select m.id, r.id, m.habit_id, m.is_live
  from public.group_members m
  join public.group_retos r on r.group_id = m.group_id and r.kind = 'marca' and r.archived_at is null
  where m.group_id = p_group_id and m.habit_id is not null
    and not exists (
      select 1 from public.group_member_retos l
      where l.member_id = m.id and l.reto_id = r.id
    );
end;
$$;

-- ================================================================== 2. pending apply lifts linked habits
create or replace function public.groups_apply_pending(p_group_id uuid, p_now timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.groups g
  set commitment_name = g.next_commitment_name, commitment_icon = g.next_commitment_icon,
      target_per_week = g.next_target_per_week, requires_photo = g.next_requires_photo,
      next_commitment_name = null, next_commitment_icon = null, next_target_per_week = null,
      next_requires_photo = null, next_effective_from = null
  where g.id = p_group_id and g.next_effective_from is not null
    and g.next_effective_from <= (p_now at time zone g.timezone)::date
    and exists (select 1 from public.group_weeks w where w.group_id = g.id and w.week_start = g.next_effective_from - 7);

  insert into public.group_reto_quantity_targets (reto_id, effective_from, quantity_target)
  select r.id, r.next_effective_from, r.next_quantity_target
  from public.group_retos r
  where r.group_id = p_group_id and r.kind = 'cantidad' and r.next_effective_from is not null
    and r.next_quantity_target is not null
    and r.next_effective_from <= (p_now at time zone (select g.timezone from public.groups g where g.id = p_group_id))::date
    and exists (select 1 from public.group_weeks w where w.group_id = p_group_id and w.week_start = r.next_effective_from - 7)
  on conflict (reto_id, effective_from) do update set quantity_target = excluded.quantity_target;

  update public.habits h
     set quantity_target = r.next_quantity_target
    from public.group_member_retos l
    join public.group_retos r on r.id = l.reto_id
   where r.group_id = p_group_id and r.kind = 'cantidad' and r.next_effective_from is not null
     and r.next_quantity_target is not null
     and r.next_effective_from <= (p_now at time zone (select g.timezone from public.groups g where g.id = p_group_id))::date
     and exists (select 1 from public.group_weeks w where w.group_id = p_group_id and w.week_start = r.next_effective_from - 7)
     and l.habit_id = h.id and l.is_live
     and h.quantity_target < r.next_quantity_target;

  update public.habits h
     set requires_photo = true
    from public.group_member_retos l
    join public.group_retos r on r.id = l.reto_id
   where r.group_id = p_group_id and r.kind = 'marca' and r.next_effective_from is not null
     and r.next_requires_photo
     and r.next_effective_from <= (p_now at time zone (select g.timezone from public.groups g where g.id = p_group_id))::date
     and exists (select 1 from public.group_weeks w where w.group_id = p_group_id and w.week_start = r.next_effective_from - 7)
     and l.habit_id = h.id and l.is_live
     and not h.requires_photo;

  update public.group_retos r
  set name = r.next_name,
      icon = r.next_icon,
      target_per_week = case when r.kind = 'marca' then r.next_target_per_week else r.target_per_week end,
      requires_photo = case when r.kind = 'marca' then r.next_requires_photo else false end,
      approvals_needed = case when r.kind = 'marca' then coalesce(r.next_approvals_needed, r.approvals_needed) else r.approvals_needed end,
      quantity_unit = case when r.kind = 'cantidad' then r.next_quantity_unit else r.quantity_unit end,
      quantity_label = case when r.kind = 'cantidad' then r.next_quantity_label else r.quantity_label end,
      quantity_target = case when r.kind = 'cantidad' then r.next_quantity_target else r.quantity_target end,
      quantity_step = case when r.kind = 'cantidad' then r.next_quantity_step else r.quantity_step end,
      quantity_display = case when r.kind = 'cantidad' then r.next_quantity_display else r.quantity_display end,
      glass_ml = case when r.kind = 'cantidad' then r.next_glass_ml else r.glass_ml end,
      next_name = null, next_icon = null, next_target_per_week = null, next_requires_photo = null,
      next_approvals_needed = null, next_quantity_unit = null, next_quantity_label = null,
      next_quantity_target = null, next_quantity_step = null, next_quantity_display = null,
      next_glass_ml = null, next_effective_from = null
  where r.group_id = p_group_id and r.next_effective_from is not null
    and r.next_effective_from <= (p_now at time zone (select g.timezone from public.groups g where g.id = p_group_id))::date
    and exists (select 1 from public.group_weeks w where w.group_id = p_group_id and w.week_start = r.next_effective_from - 7);
end;
$$;

-- ================================================================== 3. week close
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

create or replace function public.groups_close_group(p_group_id uuid, p_now timestamptz)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.groups;
  v_wk date;
  v_today date;
  v_n int := 0;
  v_from timestamptz;
  v_to timestamptz;
begin
  if exists (select 1 from public.group_fines f where f.group_id = p_group_id and f.status = 'proposed' and f.expires_at <= p_now) then
    begin
      perform 1 from public.groups x where x.id = p_group_id for update;
      perform public.groups_expire_fines(p_group_id, p_now);
    exception when others then
      raise warning 'groups_close_group % expiry: %', p_group_id, sqlerrm;
      return -1;
    end;
  end if;
  loop
    perform public.groups_apply_pending(p_group_id, p_now);
    select x.* into g from public.groups x where x.id = p_group_id;
    exit when g.archived_at is not null;
    select coalesce(pg_catalog.max(w.week_start) + 7,
                    public.groups_week_start((g.created_at at time zone g.timezone)::date))
      into v_wk from public.group_weeks w where w.group_id = g.id;
    v_today := (p_now at time zone g.timezone)::date;
    exit when v_wk + 7 > v_today;
    v_from := v_wk::timestamp at time zone g.timezone;
    v_to := (v_wk + 7)::timestamp at time zone g.timezone;
    -- a photo can still be rejected for 24 hours: wait until the last photos of the week are older than that
    if exists (
      select 1
      from public.group_retos r
      join public.group_member_retos l on l.reto_id = r.id and l.habit_id is not null
      join public.group_members m on m.id = l.member_id
      join public.checkins c on c.habit_id = l.habit_id
      where r.group_id = g.id and r.kind = 'marca' and r.requires_photo
        and (r.archived_at is null or r.archived_at >= v_to)
        and c.local_date between v_wk and v_wk + 6 and c.photo_path is not null
        and c.rejected_at is null and c.created_at > p_now - interval '24 hours'
    ) or (
      g.requires_photo and exists (
        select 1 from public.group_members m
        join public.checkins c on c.habit_id = m.habit_id
        where m.group_id = g.id and c.local_date between v_wk and v_wk + 6 and c.photo_path is not null
          and c.rejected_at is null and c.created_at > p_now - interval '24 hours'
      )
    ) then
      exit;
    end if;
    begin
      perform public.groups_close_week(g.id, v_wk, p_now);
      v_n := v_n + 1;
    exception when others then
      raise warning 'groups_close_group % week %: %', g.id, v_wk, sqlerrm;
      return -(v_n + 1);
    end;
  end loop;
  return v_n;
end;
$$;

-- ================================================================== 4. add reto notice
create or replace function public.add_group_reto(p_group_id uuid, p_reto jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.groups_actor();
  g public.groups;
  v_live int;
  v_sort int;
  v_id uuid;
  v_fine boolean;
begin
  g := public.groups_lock_admin(v_uid, p_group_id);
  perform public.groups_validate_reto(p_reto);
  select pg_catalog.count(*)::int, coalesce(pg_catalog.max(r.sort_order), -1) + 1
    into v_live, v_sort
  from public.group_retos r
  where r.group_id = g.id and public.groups_reto_live(r.archived_at);
  if v_live >= 5 then
    raise exception 'reto_limit';
  end if;
  v_id := public.groups_insert_reto(g.id, p_reto, v_sort);
  v_fine := exists (select 1 from public.group_fines f where f.group_id = g.id and f.status = 'active');
  insert into public.notifications (user_id, type, payload)
  select m.user_id, 'group_reto_added',
         pg_catalog.jsonb_build_object(
           'group_id', g.id,
           'reto_name', pg_catalog.btrim(p_reto ->> 'name'),
           'fine_applies', v_fine
         )
  from public.group_members m
  join public.profiles p on p.id = m.user_id and p.deleted_at is null
  where m.group_id = g.id and m.left_at is null;
  return v_id;
end;
$$;

-- ================================================================== 5. history reads
drop function if exists public.group_history(uuid, integer);
create function public.group_history(p_group_id uuid, p_limit integer default 12)
returns table (
  week_start date, target_per_week integer, requires_photo boolean,
  members_counted integer, members_complied integer, my_complied boolean, retos jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := public.groups_actor();
  v_limit integer := greatest(1, least(52, coalesce(p_limit, 12)));
begin
  if public.groups_member_role(v_uid, p_group_id) is null then
    raise exception 'group_not_found';
  end if;
  return query
  select w.week_start, w.target_per_week, w.requires_photo, w.members_counted, w.members_complied, r.complied,
         coalesce(
           (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                     'reto_id', s.reto_id, 'kind', s.kind, 'name', s.name, 'icon', s.icon,
                     'target_per_week', s.target_per_week, 'requires_photo', s.requires_photo,
                     'quantity_unit', s.quantity_unit, 'quantity_target', s.quantity_target
                   ) order by s.sort_order, s.reto_id)
              from public.group_week_retos s
             where s.group_id = w.group_id and s.week_start = w.week_start),
           pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
             'kind', 'marca', 'name', w.commitment_name, 'target_per_week', w.target_per_week,
             'requires_photo', w.requires_photo
           ))
         )
  from public.group_weeks w
  left join public.group_week_results r on r.group_id = w.group_id and r.week_start = w.week_start and r.user_id = v_uid and r.counted
  where w.group_id = p_group_id
  order by w.week_start desc
  limit v_limit;
end;
$$;

drop function if exists public.group_week_detail(uuid, date);
create function public.group_week_detail(p_group_id uuid, p_week_start date)
returns table (
  user_id uuid, username text, display_name text, avatar_path text, avatar_preset smallint,
  done integer, target integer, complied boolean, retos jsonb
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
  select r.user_id, p.username::text, p.display_name, p.avatar_path, p.avatar_preset, r.done, r.target, r.complied,
         coalesce(
           (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                     'reto_id', x.reto_id, 'kind', s.kind, 'name', s.name, 'linked', x.linked,
                     'done', x.done, 'target', x.target, 'complied', x.complied
                   ) order by s.sort_order, x.reto_id)
              from public.group_week_reto_results x
              join public.group_week_retos s on s.group_id = x.group_id and s.week_start = x.week_start and s.reto_id = x.reto_id
             where x.group_id = r.group_id and x.week_start = r.week_start and x.user_id = r.user_id),
           '[]'::jsonb
         )
  from public.group_week_results r
  join public.profiles p on p.id = r.user_id
  where r.group_id = p_group_id and r.week_start = p_week_start and r.counted
  order by r.done desc, p.username::text, r.user_id;
end;
$$;

-- ================================================================== 6. period_closed on every linked reto habit
create or replace function public.habit_date_period_closed(p_habit_id uuid, p_date date)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return false;
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_uid and p.deleted_at is null) then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  return exists (
    select 1
    from public.habits h
    join public.challenge_items i on (i.creator_habit_id = h.id or i.rival_habit_id = h.id) and i.status = 'active'
    join public.challenge_periods cp on cp.challenge_id = i.challenge_id
    where h.id = p_habit_id and h.user_id = v_uid
      and cp.closed_at is not null
      and p_date between cp.period_start and cp.period_end
      and p_date >= i.starts_on
  ) or exists (
    select 1
    from public.group_members m
    join public.groups g on g.id = m.group_id
    join public.group_weeks w on w.group_id = m.group_id
    where m.user_id = v_uid
      and p_date between w.week_start and w.week_start + 6
      and p_date >= m.joined_on
      and (m.left_at is null or p_date <= (m.left_at at time zone g.timezone)::date)
      and (
        m.habit_id = p_habit_id
        or exists (
          select 1 from public.group_member_retos l
          where l.member_id = m.id and l.habit_id = p_habit_id
        )
      )
  );
end;
$$;

create function public.quantity_entries_period_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if public.habit_date_period_closed(old.habit_id, old.local_date) then
      raise exception 'period_closed';
    end if;
  end if;
  return old;
end;
$$;
revoke execute on function public.quantity_entries_period_guard() from public, anon, authenticated;
create trigger quantity_entries_period_guard
  before delete on public.quantity_entries
  for each row execute function public.quantity_entries_period_guard();

create or replace function public.remove_quantity_entry(p_entry_id uuid)
returns table (total numeric, target numeric, done boolean)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid;
  v_today date;
  v_habit uuid;
  v_date date;
  v_type text;
  v_target numeric;
  v_total numeric;
begin
  select a.uid, a.today into v_uid, v_today from public.v4_actor() a;

  select e.habit_id, e.local_date into v_habit, v_date
  from public.quantity_entries e
  where e.id = p_entry_id and e.user_id = v_uid;
  if not found then
    raise exception 'entry_not_found';
  end if;
  if v_date <> v_today then
    raise exception 'entry_not_today';
  end if;
  if public.habit_date_period_closed(v_habit, v_date) then
    raise exception 'period_closed';
  end if;

  select h.log_type, h.quantity_target into v_type, v_target
  from public.habits h
  where h.id = v_habit and h.user_id = v_uid and h.archived_at is null
  for update;
  if not found then
    raise exception 'habit_not_found';
  end if;
  if v_type <> 'quantity' then
    raise exception 'log_type_mismatch';
  end if;

  delete from public.quantity_entries e where e.id = p_entry_id;
  select coalesce(sum(e.amount), 0) into v_total
  from public.quantity_entries e where e.habit_id = v_habit and e.local_date = v_today;

  if v_total < v_target and not exists (
    select 1
    from public.challenge_items i
    join public.challenge_periods cp on cp.challenge_id = i.challenge_id
    where (i.creator_habit_id = v_habit or i.rival_habit_id = v_habit)
      and i.status = 'active'
      and cp.closed_at is not null
      and v_today between cp.period_start and cp.period_end
      and v_today >= i.starts_on
  ) then
    delete from public.checkins c where c.habit_id = v_habit and c.local_date = v_today;
  end if;

  return query select v_total, v_target, exists (
    select 1 from public.checkins c where c.habit_id = v_habit and c.local_date = v_today
  );
end;
$$;

revoke execute on function
  public.groups_ensure_retos(uuid),
  public.groups_apply_pending(uuid, timestamptz),
  public.groups_close_week(uuid, date, timestamptz),
  public.groups_close_group(uuid, timestamptz)
  from public, anon, authenticated;

revoke execute on function public.group_history(uuid, integer), public.group_week_detail(uuid, date),
  public.add_group_reto(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.group_history(uuid, integer), public.group_week_detail(uuid, date),
  public.add_group_reto(uuid, jsonb)
  to authenticated;

revoke execute on function public.habit_date_period_closed(uuid, date) from public, anon;
grant execute on function public.habit_date_period_closed(uuid, date) to authenticated;
revoke execute on function public.remove_quantity_entry(uuid) from public, anon;
grant execute on function public.remove_quantity_entry(uuid) to authenticated;
