-- Local already applied 20261219193000. After groups_apply_pending copies next_*
-- onto the live marca columns, last week's wall still needs the photo and
-- approvals rule that applied on each check-in's local_date.
-- Fresh apply also gets this body from 20261219190000. Hosted is not migrated here.
-- group_reto_photo_rules stays off the Data API: RLS on, no client grants.

create table if not exists public.group_reto_photo_rules (
  reto_id uuid not null references public.group_retos (id),
  effective_from date not null,
  requires_photo boolean not null,
  approvals_needed integer not null,
  primary key (reto_id, effective_from),
  constraint group_reto_photo_rules_approvals_check check (approvals_needed between 1 and 10)
);
alter table public.group_reto_photo_rules enable row level security;
revoke all on public.group_reto_photo_rules from public, anon, authenticated;

insert into public.group_reto_photo_rules (reto_id, effective_from, requires_photo, approvals_needed)
select r.id, date '1970-01-01', r.requires_photo, greatest(1, least(10, coalesce(r.approvals_needed, 1)))
from public.group_retos r
where r.kind = 'marca'
on conflict (reto_id, effective_from) do nothing;

create or replace function public.groups_reto_photo_rules_ins()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'marca' then
    insert into public.group_reto_photo_rules (reto_id, effective_from, requires_photo, approvals_needed)
    values (new.id, date '1970-01-01', new.requires_photo, greatest(1, least(10, coalesce(new.approvals_needed, 1))))
    on conflict (reto_id, effective_from) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists group_retos_photo_rules_ins on public.group_retos;
create trigger group_retos_photo_rules_ins
  after insert on public.group_retos
  for each row execute function public.groups_reto_photo_rules_ins();

revoke execute on function public.groups_reto_photo_rules_ins() from public, anon, authenticated;

create or replace function public.groups_reto_photo_needed(r public.group_retos, p_day date)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case
    when r.kind <> 'marca' then false
    when r.next_effective_from is not null and r.next_effective_from <= p_day
      then coalesce(r.next_requires_photo, r.requires_photo)
    else coalesce(
      (select h.requires_photo
         from public.group_reto_photo_rules h
        where h.reto_id = r.id and h.effective_from <= p_day
        order by h.effective_from desc
        limit 1),
      r.requires_photo)
  end;
$$;

create or replace function public.groups_reto_approvals(r public.group_retos, p_day date)
returns integer
language sql
stable
set search_path = ''
as $$
  select case
    when r.kind <> 'marca' then r.approvals_needed
    when r.next_effective_from is not null and r.next_effective_from <= p_day
      then coalesce(r.next_approvals_needed, r.approvals_needed)
    else coalesce(
      (select h.approvals_needed
         from public.group_reto_photo_rules h
        where h.reto_id = r.id and h.effective_from <= p_day
        order by h.effective_from desc
        limit 1),
      r.approvals_needed)
  end;
$$;

revoke execute on function
  public.groups_reto_photo_needed(public.group_retos, date),
  public.groups_reto_approvals(public.group_retos, date)
  from public, anon, authenticated;

create or replace function public.groups_insert_reto(p_group_id uuid, p_reto jsonb, p_sort int)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_kind text := p_reto ->> 'kind';
begin
  perform public.groups_validate_reto(p_reto);
  if v_kind = 'marca' then
    insert into public.group_retos (
      group_id, kind, name, icon, target_per_week, requires_photo, approvals_needed, sort_order
    ) values (
      p_group_id, 'marca', pg_catalog.btrim(p_reto ->> 'name'), p_reto ->> 'icon',
      (p_reto ->> 'targetPerWeek')::int, (p_reto ->> 'requiresPhoto')::boolean,
      coalesce((p_reto ->> 'approvalsNeeded')::int, 1), p_sort
    ) returning id into v_id;
  else
    insert into public.group_retos (
      group_id, kind, name, icon, requires_photo, quantity_unit, quantity_label, quantity_target,
      quantity_step, quantity_display, glass_ml, sort_order
    ) values (
      p_group_id, 'cantidad', pg_catalog.btrim(p_reto ->> 'name'), p_reto ->> 'icon', false,
      p_reto -> 'quantity' ->> 'unit',
      case when p_reto -> 'quantity' ->> 'unit' = 'custom' then pg_catalog.btrim(p_reto -> 'quantity' ->> 'label') end,
      (p_reto -> 'quantity' ->> 'target')::numeric,
      (p_reto -> 'quantity' ->> 'step')::numeric,
      p_reto -> 'quantity' ->> 'display',
      coalesce((p_reto -> 'quantity' ->> 'glassMl')::int, 250),
      p_sort
    ) returning id into v_id;
    insert into public.group_reto_quantity_targets (reto_id, effective_from, quantity_target)
    values (v_id, date '1970-01-01', (p_reto -> 'quantity' ->> 'target')::numeric);
  end if;
  return v_id;
end;
$$;

revoke execute on function public.groups_insert_reto(uuid, jsonb, integer) from public, anon, authenticated;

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

  insert into public.group_reto_photo_rules (reto_id, effective_from, requires_photo, approvals_needed)
  select r.id, r.next_effective_from,
         coalesce(r.next_requires_photo, r.requires_photo),
         greatest(1, least(10, coalesce(r.next_approvals_needed, r.approvals_needed, 1)))
  from public.group_retos r
  where r.group_id = p_group_id and r.kind = 'marca' and r.next_effective_from is not null
    and r.next_effective_from <= (p_now at time zone (select g.timezone from public.groups g where g.id = p_group_id))::date
    and exists (select 1 from public.group_weeks w where w.group_id = p_group_id and w.week_start = r.next_effective_from - 7)
  on conflict (reto_id, effective_from) do update
    set requires_photo = excluded.requires_photo,
        approvals_needed = excluded.approvals_needed;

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

revoke execute on function public.groups_apply_pending(uuid, timestamptz) from public, anon, authenticated;

-- Board and week close must keep using each date's photo/approvals rule after apply.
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
               and c.local_date >= m.joined_on
               and public.groups_marca_checkin_counts(
                     c,
                     public.groups_reto_photo_needed(r, c.local_date),
                     public.groups_reto_approvals(r, c.local_date))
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
  select g.id, p_week, r.id, r.kind, r.name, r.icon, r.target_per_week,
         public.groups_reto_photo_needed(r, p_week),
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
     and public.groups_marca_checkin_counts(
           c,
           linked.requires_photo,
           coalesce((select public.groups_reto_approvals(rr, p_week) from public.group_retos rr where rr.id = linked.reto_id), 1))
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
    -- members can still vote O/X for 24 hours: wait until the last photos of the week are older than that
    if exists (
      select 1
      from public.group_retos r
      join public.group_member_retos l on l.reto_id = r.id and l.habit_id is not null
      join public.group_members m on m.id = l.member_id
      join public.checkins c on c.habit_id = l.habit_id
      where r.group_id = g.id and r.kind = 'marca' and public.groups_reto_photo_needed(r, v_wk)
        and (r.archived_at is null or r.archived_at >= v_to)
        and c.local_date between v_wk and v_wk + 6 and c.photo_path is not null
        and c.created_at > p_now - interval '24 hours'
    ) or (
      g.requires_photo and exists (
        select 1 from public.group_members m
        join public.checkins c on c.habit_id = m.habit_id
        where m.group_id = g.id and c.local_date between v_wk and v_wk + 6 and c.photo_path is not null
          and c.created_at > p_now - interval '24 hours'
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

revoke execute on function public.groups_close_group(uuid, timestamptz) from public, anon, authenticated;
