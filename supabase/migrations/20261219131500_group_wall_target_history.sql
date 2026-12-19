-- Local already applied 20261219130000. After groups_apply_pending copies next_* onto the
-- live cantidad columns, the wall still needs the target that applied on each earlier date.
-- Hosted has not applied Task 3.

create table if not exists public.group_reto_quantity_targets (
  reto_id uuid not null references public.group_retos (id),
  effective_from date not null,
  quantity_target numeric(10, 2) not null,
  primary key (reto_id, effective_from)
);
alter table public.group_reto_quantity_targets enable row level security;
revoke all on public.group_reto_quantity_targets from public, anon, authenticated;
insert into public.group_reto_quantity_targets (reto_id, effective_from, quantity_target)
select r.id, date '1970-01-01', r.quantity_target
from public.group_retos r
where r.kind = 'cantidad' and r.quantity_target is not null
on conflict (reto_id, effective_from) do nothing;

create or replace function public.groups_cantidad_target_on(r public.group_retos, p_date date)
returns numeric
language sql
stable
set search_path = ''
as $$
  select case
    when r.next_effective_from is not null and p_date >= r.next_effective_from then r.next_quantity_target
    else coalesce(
      (select t.quantity_target
         from public.group_reto_quantity_targets t
        where t.reto_id = r.id and t.effective_from <= p_date
        order by t.effective_from desc
        limit 1),
      r.quantity_target)
  end;
$$;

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

revoke execute on function
  public.groups_cantidad_target_on(public.group_retos, date),
  public.groups_insert_reto(uuid, jsonb, integer),
  public.groups_apply_pending(uuid, timestamptz)
  from public, anon, authenticated;

revoke execute on function public.group_wall(uuid, timestamptz, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.group_wall(uuid, timestamptz, uuid, integer)
  to authenticated;
