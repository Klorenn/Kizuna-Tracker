-- Group retos RPCs (Task 3 of docs/superpowers/plans/2026-12-18-grupos-retos-publicos.md).
-- 20261218183000 would sort before already-applied 20261219110444 and 20261219110748, so this
-- file uses a timestamp after 20261219110748. Drops the temporary Task 2 sync triggers.
-- Old groups.commitment_* columns stay. Photo O/X voting is a later task: approvals_needed stays
-- on the reto (default 1) and marca counting is unchanged.

-- ================================================================== 1. drop Task 2 sync
drop trigger if exists groups_sync_reto_from_commitment on public.groups;
drop trigger if exists group_members_sync_reto_link on public.group_members;
drop function if exists public.groups_sync_reto_from_commitment();
drop function if exists public.groups_sync_member_reto_link();

-- Cantidad targets that applied on each date. The wall still lists earlier weeks after
-- groups_apply_pending copies next_* onto the live columns and clears next_effective_from.
create table public.group_reto_quantity_targets (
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
where r.kind = 'cantidad' and r.quantity_target is not null;

-- ================================================================== 2. helpers
create function public.groups_reto_live(p_archived_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_archived_at is null or p_archived_at > pg_catalog.now();
$$;

create function public.groups_reto_json(r public.group_retos, p_today date)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_pend boolean := r.next_effective_from is not null and r.next_effective_from <= p_today;
begin
  if r.kind = 'marca' then
    return pg_catalog.jsonb_build_object(
      'id', r.id,
      'kind', r.kind,
      'name', case when v_pend then r.next_name else r.name end,
      'icon', case when v_pend then r.next_icon else r.icon end,
      'targetPerWeek', case when v_pend then r.next_target_per_week else r.target_per_week end,
      'requiresPhoto', case when v_pend then r.next_requires_photo else r.requires_photo end,
      'approvalsNeeded', case when v_pend then coalesce(r.next_approvals_needed, r.approvals_needed) else r.approvals_needed end,
      'sortOrder', r.sort_order,
      'archivesFrom', case when r.archived_at is null then null
        else pg_catalog.to_char((r.archived_at at time zone 'UTC'), 'YYYY-MM-DD') end,
      'next', case when r.next_name is not null and not v_pend then pg_catalog.jsonb_build_object(
        'name', r.next_name, 'icon', r.next_icon, 'targetPerWeek', r.next_target_per_week,
        'requiresPhoto', r.next_requires_photo, 'approvalsNeeded', r.next_approvals_needed,
        'effectiveFrom', r.next_effective_from) end
    );
  end if;
  return pg_catalog.jsonb_build_object(
    'id', r.id,
    'kind', r.kind,
    'name', case when v_pend then r.next_name else r.name end,
    'icon', case when v_pend then r.next_icon else r.icon end,
    'quantity', pg_catalog.jsonb_build_object(
      'unit', case when v_pend then r.next_quantity_unit else r.quantity_unit end,
      'label', case when v_pend then r.next_quantity_label else r.quantity_label end,
      'target', case when v_pend then r.next_quantity_target else r.quantity_target end,
      'step', case when v_pend then r.next_quantity_step else r.quantity_step end,
      'display', case when v_pend then r.next_quantity_display else r.quantity_display end,
      'glassMl', case when v_pend then r.next_glass_ml else r.glass_ml end
    ),
    'sortOrder', r.sort_order,
    'archivesFrom', case when r.archived_at is null then null
      else pg_catalog.to_char((r.archived_at at time zone 'UTC'), 'YYYY-MM-DD') end,
    'next', case when r.next_name is not null and not v_pend then pg_catalog.jsonb_build_object(
      'name', r.next_name, 'icon', r.next_icon,
      'quantity', pg_catalog.jsonb_build_object(
        'unit', r.next_quantity_unit, 'label', r.next_quantity_label, 'target', r.next_quantity_target,
        'step', r.next_quantity_step, 'display', r.next_quantity_display, 'glassMl', r.next_glass_ml),
      'effectiveFrom', r.next_effective_from) end
  );
end;
$$;

create function public.groups_validate_reto(p_reto jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_kind text;
  v_name text;
  v_icon text;
  v_target int;
  v_photo boolean;
  v_approvals int;
  v_unit text;
  v_label text;
  v_qtarget numeric;
  v_step numeric;
  v_display text;
  v_glass int;
begin
  if p_reto is null or pg_catalog.jsonb_typeof(p_reto) <> 'object' then
    raise exception 'invalid_group';
  end if;
  v_kind := p_reto ->> 'kind';
  v_name := p_reto ->> 'name';
  v_icon := p_reto ->> 'icon';
  if v_kind is null or v_kind not in ('marca', 'cantidad') then
    raise exception 'invalid_group';
  end if;
  if v_name is null or pg_catalog.char_length(pg_catalog.btrim(v_name)) not between 1 and 40
     or pg_catalog.btrim(v_name) ~ '[[:cntrl:]]' then
    raise exception 'invalid_group';
  end if;
  if v_icon is null or v_icon !~ '^[a-z][a-z0-9-]{0,31}$' then
    raise exception 'invalid_group';
  end if;
  if v_kind = 'marca' then
    if p_reto ? 'quantity' then
      raise exception 'invalid_group';
    end if;
    begin
      v_target := (p_reto ->> 'targetPerWeek')::int;
    exception when others then
      raise exception 'invalid_group';
    end;
    if p_reto -> 'requiresPhoto' is null or pg_catalog.jsonb_typeof(p_reto -> 'requiresPhoto') <> 'boolean' then
      raise exception 'invalid_group';
    end if;
    v_photo := (p_reto ->> 'requiresPhoto')::boolean;
    v_approvals := coalesce((p_reto ->> 'approvalsNeeded')::int, 1);
    perform public.groups_validate_commitment(v_name, v_icon, v_target, v_photo);
    if v_approvals is null or v_approvals not between 1 and 10 then
      raise exception 'invalid_group';
    end if;
    return;
  end if;
  if coalesce((p_reto ->> 'requiresPhoto')::boolean, false) then
    raise exception 'invalid_group';
  end if;
  if p_reto -> 'quantity' is null or pg_catalog.jsonb_typeof(p_reto -> 'quantity') <> 'object' then
    raise exception 'invalid_group';
  end if;
  v_unit := p_reto -> 'quantity' ->> 'unit';
  v_label := p_reto -> 'quantity' ->> 'label';
  v_display := p_reto -> 'quantity' ->> 'display';
  begin
    v_qtarget := (p_reto -> 'quantity' ->> 'target')::numeric;
    v_step := (p_reto -> 'quantity' ->> 'step')::numeric;
    v_glass := coalesce((p_reto -> 'quantity' ->> 'glassMl')::int, 250);
  exception when others then
    raise exception 'invalid_group';
  end;
  if v_unit is null or v_unit not in ('ml', 'steps', 'km', 'times', 'minutes', 'custom') then
    raise exception 'invalid_group';
  end if;
  if v_unit = 'custom' then
    if v_label is null or pg_catalog.char_length(pg_catalog.btrim(v_label)) not between 1 and 12 then
      raise exception 'invalid_group';
    end if;
  elsif v_label is not null then
    raise exception 'invalid_group';
  end if;
  if v_display is null or v_display not in ('base', 'glasses') then
    raise exception 'invalid_group';
  end if;
  if v_display = 'glasses' and v_unit is distinct from 'ml' then
    raise exception 'invalid_group';
  end if;
  if v_glass is null or v_glass not between 50 and 1000 then
    raise exception 'invalid_group';
  end if;
  if v_qtarget is null or v_qtarget <= 0 or v_qtarget > 100000 or v_step is null or v_step <= 0 or v_step > v_qtarget then
    raise exception 'invalid_group';
  end if;
  if v_unit not in ('km', 'custom') and (v_qtarget <> pg_catalog.trunc(v_qtarget) or v_step <> pg_catalog.trunc(v_step)) then
    raise exception 'invalid_group';
  end if;
end;
$$;

create or replace function public.groups_check_habit(p_uid uuid, p_habit_id uuid, p_requires_photo boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.habits h
  where h.id = p_habit_id and h.user_id = p_uid and h.archived_at is null and h.visibility <> 'private'
    and h.log_type is distinct from 'quantity' and (not p_requires_photo or h.requires_photo)
  for share;
  if not found then
    raise exception 'habit_not_eligible';
  end if;
  if exists (
    select 1 from public.group_member_retos l
    where l.habit_id = p_habit_id and l.is_live
  ) or exists (
    select 1 from public.group_members m where m.habit_id = p_habit_id and m.is_live
  ) then
    raise exception 'habit_in_group';
  end if;
end;
$$;

create function public.groups_check_reto_habit(p_uid uuid, p_habit_id uuid, p_reto public.group_retos)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_reto.kind = 'marca' then
    perform public.groups_check_habit(p_uid, p_habit_id, p_reto.requires_photo or coalesce(p_reto.next_requires_photo, false));
    return;
  end if;
  perform 1 from public.habits h
  where h.id = p_habit_id and h.user_id = p_uid and h.archived_at is null and h.visibility <> 'private'
    and h.log_type = 'quantity' and h.quantity_unit is not distinct from p_reto.quantity_unit
    and h.quantity_target >= p_reto.quantity_target
  for share;
  if not found then
    raise exception 'habit_not_eligible';
  end if;
  if exists (
    select 1 from public.group_member_retos l
    where l.habit_id = p_habit_id and l.is_live
  ) or exists (
    select 1 from public.group_members m where m.habit_id = p_habit_id and m.is_live
  ) then
    raise exception 'habit_in_group';
  end if;
end;
$$;

create function public.groups_insert_reto(p_group_id uuid, p_reto jsonb, p_sort int)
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

create function public.groups_cantidad_target_on(r public.group_retos, p_date date)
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

create function public.groups_sync_commitment_from_reto(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.group_retos;
begin
  select x.* into r
  from public.group_retos x
  where x.group_id = p_group_id and public.groups_reto_live(x.archived_at)
  order by case when x.kind = 'marca' then 0 else 1 end, x.sort_order, x.created_at, x.id
  limit 1;
  if r.id is null then
    return;
  end if;
  update public.groups g
  set commitment_name = r.name,
      commitment_icon = r.icon,
      target_per_week = coalesce(r.target_per_week, 7),
      requires_photo = case when r.kind = 'marca' then r.requires_photo else false end,
      next_commitment_name = r.next_name,
      next_commitment_icon = r.next_icon,
      next_target_per_week = case when r.next_name is null then null else coalesce(r.next_target_per_week, 7) end,
      next_requires_photo = case when r.next_name is null then null else coalesce(r.next_requires_photo, false) end,
      next_effective_from = r.next_effective_from
  where g.id = p_group_id;
end;
$$;

create function public.groups_release_member_retos(p_member_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.group_member_retos l set is_live = false where l.member_id = p_member_id and l.is_live;
$$;

-- ================================================================== 3. create / join / reto writes
drop function if exists public.create_group(text, text, text, text, text, text, integer, boolean, uuid);

create function public.create_group(
  p_name text, p_icon text, p_color text, p_description text, p_reto jsonb, p_habit_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.groups_actor();
  v_tz text;
  v_id uuid;
  v_on date;
  v_reto uuid;
  r public.group_retos;
  v_member uuid;
begin
  perform public.groups_validate_info(p_name, p_icon, p_color, p_description);
  perform public.groups_validate_reto(p_reto);
  perform 1 from public.profiles p where p.id = v_uid and p.deleted_at is null for no key update;
  if (select pg_catalog.count(*) from public.group_members m where m.user_id = v_uid and m.is_live) >= 10 then
    raise exception 'group_limit';
  end if;

  select p.timezone into v_tz from public.profiles p where p.id = v_uid;
  v_on := (pg_catalog.now() at time zone v_tz)::date;
  insert into public.groups (name, icon, color, description, commitment_name, commitment_icon, target_per_week,
                             requires_photo, timezone, created_by)
  values (pg_catalog.btrim(p_name), p_icon, p_color, nullif(pg_catalog.btrim(p_description), ''),
          pg_catalog.btrim(p_reto ->> 'name'), p_reto ->> 'icon',
          case when p_reto ->> 'kind' = 'marca' then (p_reto ->> 'targetPerWeek')::int else 7 end,
          case when p_reto ->> 'kind' = 'marca' then (p_reto ->> 'requiresPhoto')::boolean else false end,
          v_tz, v_uid)
  returning id into v_id;

  v_reto := public.groups_insert_reto(v_id, p_reto, 0);
  select x.* into r from public.group_retos x where x.id = v_reto;
  perform public.groups_check_reto_habit(v_uid, p_habit_id, r);

  begin
    insert into public.group_members (group_id, user_id, role, habit_id, joined_on, counts_from)
    values (v_id, v_uid, 'admin', p_habit_id, v_on, public.groups_counts_from(v_on))
    returning id into v_member;
  exception when unique_violation then
    raise exception 'habit_in_group';
  end;
  insert into public.group_member_retos (member_id, reto_id, habit_id, is_live)
  values (v_member, v_reto, p_habit_id, true);
  return v_id;
end;
$$;

drop function if exists public.join_group(text, uuid);

create function public.join_group(p_code text, p_links jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.groups_actor();
  v_gid uuid;
  g public.groups;
  v_inv public.group_invites;
  v_on date;
  v_name text;
  v_code text;
  v_member uuid;
  v_live int;
  v_link jsonb;
  v_reto public.group_retos;
  v_habit uuid;
  v_first uuid;
  v_seen uuid[] := '{}';
begin
  perform 1 from public.profiles p where p.id = v_uid and p.deleted_at is null for no key update;
  delete from public.group_join_attempts a where a.user_id = v_uid and a.attempted_at < pg_catalog.now() - interval '24 hours';
  if (select pg_catalog.count(*) from public.group_join_attempts a
      where a.user_id = v_uid and a.attempted_at > pg_catalog.now() - interval '1 hour') >= 10 then
    raise exception 'too_many_attempts';
  end if;
  v_code := public.groups_normalize_code(p_code);
  if v_code is null then
    insert into public.group_join_attempts (user_id) values (v_uid);
    return null;
  end if;
  select i.group_id into v_gid from public.group_invites i where i.code = v_code;
  if not found then
    insert into public.group_join_attempts (user_id) values (v_uid);
    return null;
  end if;
  select x.* into g from public.groups x where x.id = v_gid for update;
  if g.archived_at is not null then
    insert into public.group_join_attempts (user_id) values (v_uid);
    return null;
  end if;
  select i.* into v_inv from public.group_invites i where i.code = v_code for update;
  if not found then
    insert into public.group_join_attempts (user_id) values (v_uid);
    return null;
  end if;
  if exists (select 1 from public.group_members m
             where m.group_id = g.id and m.user_id = v_uid and m.left_reason = 'removed' and m.left_at >= v_inv.created_at) then
    insert into public.group_join_attempts (user_id) values (v_uid);
    return null;
  end if;
  if v_inv.expires_at <= pg_catalog.now() or v_inv.uses >= v_inv.max_uses then
    insert into public.group_join_attempts (user_id) values (v_uid);
    return null;
  end if;
  if public.groups_member_role(v_uid, g.id) is not null then
    raise exception 'already_member';
  end if;
  if (select pg_catalog.count(*) from public.group_members m where m.group_id = g.id and m.left_at is null) >= 50 then
    raise exception 'group_full';
  end if;
  if (select pg_catalog.count(*) from public.group_members m where m.user_id = v_uid and m.is_live) >= 10 then
    raise exception 'group_limit';
  end if;

  if p_links is null or pg_catalog.jsonb_typeof(p_links) <> 'array' then
    raise exception 'habit_not_eligible';
  end if;
  select pg_catalog.count(*)::int into v_live
  from public.group_retos r
  where r.group_id = g.id and public.groups_reto_live(r.archived_at);
  if pg_catalog.jsonb_array_length(p_links) <> v_live then
    raise exception 'habit_not_eligible';
  end if;

  for v_link in select value from pg_catalog.jsonb_array_elements(p_links)
  loop
    begin
      v_habit := (v_link ->> 'habit_id')::uuid;
      select x.* into v_reto from public.group_retos x
      where x.id = (v_link ->> 'reto_id')::uuid and x.group_id = g.id and public.groups_reto_live(x.archived_at);
    exception when others then
      raise exception 'habit_not_eligible';
    end;
    if v_reto.id is null or v_habit is null then
      raise exception 'habit_not_eligible';
    end if;
    if v_reto.id = any (v_seen) or v_habit = any (v_seen) then
      raise exception 'habit_in_group';
    end if;
    v_seen := v_seen || v_reto.id || v_habit;
    perform public.groups_check_reto_habit(v_uid, v_habit, v_reto);
    if v_first is null then
      v_first := v_habit;
    end if;
  end loop;

  if (select pg_catalog.count(distinct (e ->> 'reto_id')) from pg_catalog.jsonb_array_elements(p_links) e) <> v_live then
    raise exception 'habit_not_eligible';
  end if;

  v_on := (pg_catalog.now() at time zone g.timezone)::date;
  begin
    insert into public.group_members (group_id, user_id, role, habit_id, joined_on, counts_from)
    values (g.id, v_uid, 'member', v_first, v_on, public.groups_counts_from(v_on))
    returning id into v_member;
  exception when unique_violation then
    raise exception 'habit_in_group';
  end;
  insert into public.group_member_retos (member_id, reto_id, habit_id, is_live)
  select v_member, (e ->> 'reto_id')::uuid, (e ->> 'habit_id')::uuid, true
  from pg_catalog.jsonb_array_elements(p_links) e;
  update public.group_invites i set uses = i.uses + 1 where i.code = v_inv.code;

  select p.display_name into v_name from public.profiles p where p.id = v_uid;
  insert into public.notifications (user_id, type, payload)
  select m.user_id, 'group_member_joined',
         pg_catalog.jsonb_build_object('group_id', g.id, 'group_name', g.name, 'user_id', v_uid, 'display_name', v_name)
  from public.group_members m
  join public.profiles p on p.id = m.user_id and p.deleted_at is null
  where m.group_id = g.id and m.role = 'admin' and m.left_at is null and m.user_id <> v_uid;
  return g.id;
end;
$$;

create function public.add_group_reto(p_group_id uuid, p_reto jsonb)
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
  return public.groups_insert_reto(g.id, p_reto, v_sort);
end;
$$;

create function public.set_group_reto(p_reto_id uuid, p_reto jsonb)
returns date
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.groups_actor();
  r public.group_retos;
  g public.groups;
  v_from date;
  v_today date;
begin
  select x.* into r from public.group_retos x where x.id = p_reto_id;
  if r.id is null or public.groups_member_role(v_uid, r.group_id) is null then
    raise exception 'group_not_found';
  end if;
  g := public.groups_lock_admin(v_uid, r.group_id);
  select x.* into r from public.group_retos x where x.id = p_reto_id for update;
  if r.id is null or not public.groups_reto_live(r.archived_at) then
    raise exception 'group_not_found';
  end if;
  perform public.groups_validate_reto(p_reto);
  if (p_reto ->> 'kind') is distinct from r.kind then
    raise exception 'reto_kind_locked';
  end if;
  if r.kind = 'cantidad' and (p_reto -> 'quantity' ->> 'unit') is distinct from r.quantity_unit then
    raise exception 'reto_kind_locked';
  end if;
  perform public.groups_apply_pending(g.id, pg_catalog.now());
  select x.* into r from public.group_retos x where x.id = p_reto_id;
  v_today := (pg_catalog.now() at time zone g.timezone)::date;
  if r.next_effective_from is not null and r.next_effective_from <= v_today then
    raise exception 'commitment_change_pending';
  end if;
  v_from := public.groups_next_monday(v_today);
  if r.kind = 'marca' then
    update public.group_retos x
    set next_name = pg_catalog.btrim(p_reto ->> 'name'),
        next_icon = p_reto ->> 'icon',
        next_target_per_week = (p_reto ->> 'targetPerWeek')::int,
        next_requires_photo = (p_reto ->> 'requiresPhoto')::boolean,
        next_approvals_needed = coalesce((p_reto ->> 'approvalsNeeded')::int, r.approvals_needed),
        next_quantity_unit = null, next_quantity_label = null, next_quantity_target = null,
        next_quantity_step = null, next_quantity_display = null, next_glass_ml = null,
        next_effective_from = v_from
    where x.id = r.id;
  else
    update public.group_retos x
    set next_name = pg_catalog.btrim(p_reto ->> 'name'),
        next_icon = p_reto ->> 'icon',
        next_target_per_week = null,
        next_requires_photo = false,
        next_approvals_needed = null,
        next_quantity_unit = p_reto -> 'quantity' ->> 'unit',
        next_quantity_label = case when p_reto -> 'quantity' ->> 'unit' = 'custom'
                                   then pg_catalog.btrim(p_reto -> 'quantity' ->> 'label') end,
        next_quantity_target = (p_reto -> 'quantity' ->> 'target')::numeric,
        next_quantity_step = (p_reto -> 'quantity' ->> 'step')::numeric,
        next_quantity_display = p_reto -> 'quantity' ->> 'display',
        next_glass_ml = coalesce((p_reto -> 'quantity' ->> 'glassMl')::int, 250),
        next_effective_from = v_from
    where x.id = r.id;
  end if;
  perform public.groups_sync_commitment_from_reto(g.id);
  return v_from;
end;
$$;

create function public.archive_group_reto(p_reto_id uuid)
returns date
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.groups_actor();
  r public.group_retos;
  g public.groups;
  v_live int;
  v_from date;
  v_at timestamptz;
begin
  select x.* into r from public.group_retos x where x.id = p_reto_id;
  if r.id is null or public.groups_member_role(v_uid, r.group_id) is null then
    raise exception 'group_not_found';
  end if;
  g := public.groups_lock_admin(v_uid, r.group_id);
  select x.* into r from public.group_retos x where x.id = p_reto_id for update;
  if r.id is null or not public.groups_reto_live(r.archived_at) then
    raise exception 'group_not_found';
  end if;
  -- A reto already scheduled to archive stays live until Monday, but it no longer
  -- counts toward the last-reto guard: otherwise two archives in one week empty the group.
  select pg_catalog.count(*)::int into v_live
  from public.group_retos x
  where x.group_id = g.id and x.archived_at is null;
  if v_live <= 1 then
    raise exception 'last_reto';
  end if;
  v_from := public.groups_next_monday((pg_catalog.now() at time zone g.timezone)::date);
  v_at := v_from::timestamp at time zone g.timezone;
  update public.group_retos x set archived_at = v_at where x.id = r.id;
  perform public.groups_sync_commitment_from_reto(g.id);
  return v_from;
end;
$$;

create function public.link_group_reto(p_reto_id uuid, p_habit_id uuid)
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

create or replace function public.set_group_commitment(
  p_group_id uuid, p_commitment_name text, p_commitment_icon text, p_target_per_week integer, p_requires_photo boolean
)
returns date
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.groups_actor();
  g public.groups;
  v_from date;
  v_reto uuid;
begin
  g := public.groups_lock_admin(v_uid, p_group_id);
  perform public.groups_validate_commitment(p_commitment_name, p_commitment_icon, p_target_per_week, p_requires_photo);
  perform public.groups_apply_pending(g.id, pg_catalog.now());
  select x.* into g from public.groups x where x.id = g.id;
  if g.next_effective_from is not null and g.next_effective_from <= (pg_catalog.now() at time zone g.timezone)::date then
    raise exception 'commitment_change_pending';
  end if;
  v_from := public.groups_next_monday((pg_catalog.now() at time zone g.timezone)::date);
  update public.groups x
  set next_commitment_name = pg_catalog.btrim(p_commitment_name), next_commitment_icon = p_commitment_icon,
      next_target_per_week = p_target_per_week, next_requires_photo = p_requires_photo, next_effective_from = v_from
  where x.id = g.id;
  select r.id into v_reto
  from public.group_retos r
  where r.group_id = g.id and public.groups_reto_live(r.archived_at) and r.kind = 'marca'
  order by r.sort_order, r.created_at, r.id
  limit 1;
  if v_reto is not null then
    update public.group_retos r
    set next_name = pg_catalog.btrim(p_commitment_name), next_icon = p_commitment_icon,
        next_target_per_week = p_target_per_week, next_requires_photo = p_requires_photo,
        next_approvals_needed = r.approvals_needed, next_effective_from = v_from
    where r.id = v_reto;
  end if;
  return v_from;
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

create or replace function public.archive_group(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.groups_actor();
  g public.groups;
begin
  g := public.groups_lock_admin(v_uid, p_group_id);
  update public.groups x set archived_at = pg_catalog.now() where x.id = g.id;
  update public.group_members m set is_live = false where m.group_id = g.id and m.is_live;
  update public.group_member_retos l
  set is_live = false
  from public.group_members m
  where l.member_id = m.id and m.group_id = g.id and l.is_live;
end;
$$;

create or replace function public.leave_group(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.groups_actor();
  g public.groups;
  v_role text;
  v_member uuid;
begin
  if public.groups_member_role(v_uid, p_group_id) is null then
    raise exception 'group_not_found';
  end if;
  select x.* into g from public.groups x where x.id = p_group_id for update;
  v_role := public.groups_member_role(v_uid, p_group_id);
  if v_role is null then
    raise exception 'group_not_found';
  end if;
  if v_role = 'admin' and g.archived_at is null
     and not exists (select 1 from public.group_members m
                     where m.group_id = g.id and m.left_at is null and m.role = 'admin' and m.user_id <> v_uid)
     and exists (select 1 from public.group_members m where m.group_id = g.id and m.left_at is null and m.user_id <> v_uid) then
    raise exception 'last_admin';
  end if;
  update public.group_members m
  set left_at = pg_catalog.now(), left_reason = 'left', is_live = false
  where m.group_id = g.id and m.user_id = v_uid and m.left_at is null
  returning m.id into v_member;
  perform public.groups_release_member_retos(v_member);
  if not exists (select 1 from public.group_members m where m.group_id = g.id and m.left_at is null) then
    update public.groups x set archived_at = coalesce(x.archived_at, pg_catalog.now()) where x.id = g.id;
  end if;
end;
$$;

create or replace function public.remove_group_member(p_group_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.groups_actor();
  g public.groups;
  v_member uuid;
begin
  g := public.groups_lock_admin(v_uid, p_group_id);
  if p_user_id is not distinct from v_uid then
    raise exception 'cannot_remove_self';
  end if;
  update public.group_members m
  set left_at = pg_catalog.clock_timestamp(), left_reason = 'removed', is_live = false
  where m.group_id = g.id and m.user_id = p_user_id and m.left_at is null
  returning m.id into v_member;
  if v_member is null then
    raise exception 'not_group_member';
  end if;
  perform public.groups_release_member_retos(v_member);
end;
$$;

create or replace function public.profiles_end_group_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_role text;
  v_member uuid;
begin
  for r in
    select g.id
    from public.group_members m
    join public.groups g on g.id = m.group_id
    where m.user_id = new.id and m.left_at is null
    order by g.id
    for update of g
  loop
    select m.role, m.id into v_role, v_member from public.group_members m
    where m.group_id = r.id and m.user_id = new.id and m.left_at is null;
    update public.group_members m
    set left_at = pg_catalog.now(), left_reason = 'account_deleted', is_live = false
    where m.group_id = r.id and m.user_id = new.id and m.left_at is null;
    perform public.groups_release_member_retos(v_member);
    if v_role = 'admin' and not exists (
      select 1 from public.group_members m where m.group_id = r.id and m.left_at is null and m.role = 'admin'
    ) then
      update public.group_members m set role = 'admin'
      where m.id = (select k.id from public.group_members k where k.group_id = r.id and k.left_at is null
                    order by k.joined_at, k.id limit 1);
    end if;
    if not exists (select 1 from public.group_members m where m.group_id = r.id and m.left_at is null) then
      update public.groups x set archived_at = coalesce(x.archived_at, pg_catalog.now()) where x.id = r.id;
    end if;
  end loop;
  return null;
end;
$$;

-- ================================================================== 4. reads
drop function if exists public.my_groups();
create function public.my_groups()
returns table (
  id uuid, name text, icon text, color text, role text, member_count integer,
  commitment_name text, commitment_icon text, target_per_week integer, requires_photo boolean,
  my_done integer, my_counts boolean, complied_count integer, counted_count integer, streak integer, archived boolean,
  my_habit_id uuid, retos jsonb, al_dia_count integer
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
           case when r.next_effective_from is not null and r.next_effective_from <= r.ldate
                then coalesce(r.next_requires_photo, r.requires_photo) else r.requires_photo end as photo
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
                 and c.local_date >= links.joined_on and c.rejected_at is null
                 and (not links.photo or c.photo_path is not null)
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
           order by rr.sort_order, rr.created_at, rr.id
           limit 1),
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

drop function if exists public.group_detail(uuid);
create function public.group_detail(p_group_id uuid)
returns table (
  id uuid, name text, icon text, color text, description text,
  commitment_name text, commitment_icon text, target_per_week integer, requires_photo boolean,
  next_commitment_name text, next_commitment_icon text, next_target_per_week integer, next_requires_photo boolean,
  next_effective_from date, timezone text, archived_at timestamptz,
  my_role text, my_habit_id uuid, streak integer, member_count integer,
  retos jsonb, pending_links jsonb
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
         ), '[]'::jsonb)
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

drop function if exists public.group_board(uuid);
create function public.group_board(p_group_id uuid)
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

drop function if exists public.group_wall(uuid, timestamptz, uuid, integer);
create function public.group_wall(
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

create or replace function public.group_invite_preview(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_code text := public.groups_normalize_code(p_code);
  v_today date;
begin
  if v_code is null then
    return null;
  end if;
  select pg_catalog.jsonb_build_object(
    'name', g.name, 'icon', g.icon, 'color', g.color,
    'commitment_name', g.commitment_name, 'commitment_icon', g.commitment_icon,
    'target_per_week', g.target_per_week, 'requires_photo', g.requires_photo,
    'member_count', n.c, 'full', n.c >= 50,
    'retos', coalesce((
      select pg_catalog.jsonb_agg(public.groups_reto_json(r, (pg_catalog.now() at time zone g.timezone)::date)
                                  order by r.sort_order, r.created_at, r.id)
      from public.group_retos r
      where r.group_id = g.id and public.groups_reto_live(r.archived_at)
    ), '[]'::jsonb))
  into v_result
  from public.group_invites i
  join public.groups g on g.id = i.group_id
  cross join lateral (
    select pg_catalog.count(*)::int as c from public.group_members m where m.group_id = g.id and m.left_at is null
  ) n
  where i.code = v_code and i.expires_at > pg_catalog.now() and i.uses < i.max_uses and g.archived_at is null;
  return v_result;
end;
$$;

create or replace function public.group_invite_preview_for(p_code text, p_viewer uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_code text := public.groups_normalize_code(p_code);
  v_gid uuid;
  v_result jsonb;
begin
  if v_code is null then
    return null;
  end if;
  select g.id, pg_catalog.jsonb_build_object(
    'name', g.name, 'icon', g.icon, 'color', g.color,
    'commitment_name', g.commitment_name, 'commitment_icon', g.commitment_icon,
    'target_per_week', g.target_per_week, 'requires_photo', g.requires_photo,
    'member_count', n.c, 'full', n.c >= 50,
    'retos', coalesce((
      select pg_catalog.jsonb_agg(public.groups_reto_json(r, (pg_catalog.now() at time zone g.timezone)::date)
                                  order by r.sort_order, r.created_at, r.id)
      from public.group_retos r
      where r.group_id = g.id and public.groups_reto_live(r.archived_at)
    ), '[]'::jsonb))
  into v_gid, v_result
  from public.group_invites i
  join public.groups g on g.id = i.group_id
  cross join lateral (
    select pg_catalog.count(*)::int as c from public.group_members m where m.group_id = g.id and m.left_at is null
  ) n
  where i.code = v_code and i.expires_at > pg_catalog.now() and i.uses < i.max_uses and g.archived_at is null;
  if v_result is null then
    return null;
  end if;
  if p_viewer is not null and exists (
    select 1 from public.group_members m where m.group_id = v_gid and m.user_id = p_viewer and m.left_at is null
  ) then
    v_result := v_result || pg_catalog.jsonb_build_object('member', true, 'group_id', v_gid);
  end if;
  return v_result;
end;
$$;

-- ================================================================== 5. guards and proofs
create or replace function public.habit_group_link(p_habit_id uuid)
returns table (linked boolean, requires_photo boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select true,
         coalesce(pg_catalog.bool_or(
           r.kind = 'marca' and (r.requires_photo or coalesce(r.next_requires_photo, false))
         ), false)
  from public.group_member_retos l
  join public.group_members m on m.id = l.member_id
  join public.group_retos r on r.id = l.reto_id
  where l.habit_id = p_habit_id and m.user_id = (select auth.uid()) and l.is_live and m.is_live
  having pg_catalog.count(*) > 0;
$$;

create function public.habit_group_reto(p_habit_id uuid)
returns table (kind text, quantity_unit text, quantity_target numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select r.kind, r.quantity_unit, r.quantity_target
  from public.group_member_retos l
  join public.group_members m on m.id = l.member_id
  join public.group_retos r on r.id = l.reto_id
  where l.habit_id = p_habit_id and m.user_id = (select auth.uid()) and l.is_live and m.is_live
  limit 1;
$$;

create or replace function public.habits_group_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_photo boolean;
  v_kind text;
  v_unit text;
  v_target numeric;
begin
  if current_user not in ('authenticated', 'anon') then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  select l.requires_photo into v_photo from public.habit_group_link(old.id) l;
  if not found then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'DELETE' then
    raise exception 'habit_in_group';
  end if;
  select g.kind, g.quantity_unit, g.quantity_target
    into v_kind, v_unit, v_target
  from public.habit_group_reto(old.id) g;
  if (new.visibility = 'private' and old.visibility <> 'private')
     or (new.archived_at is not null and old.archived_at is null) then
    raise exception 'habit_in_group';
  end if;
  if v_kind = 'marca' then
    if (new.log_type = 'quantity' and old.log_type is distinct from 'quantity')
       or (old.requires_photo and not new.requires_photo and v_photo) then
      raise exception 'habit_in_group';
    end if;
  elsif v_kind = 'cantidad' then
    if new.log_type is distinct from 'quantity'
       or new.quantity_unit is distinct from v_unit
       or new.quantity_target < v_target then
      raise exception 'habit_in_group';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists habits_group_guard on public.habits;
create trigger habits_group_guard
  before update of visibility, archived_at, log_type, requires_photo, quantity_unit, quantity_target on public.habits
  for each row execute function public.habits_group_guard();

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
    where c.id = v_id and c.photo_path = p_name and c.rejected_at is null and c.local_date >= om.joined_on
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

-- ================================================================== 6. grants
revoke execute on function
  public.groups_reto_live(timestamptz), public.groups_reto_json(public.group_retos, date),
  public.groups_validate_reto(jsonb), public.groups_check_reto_habit(uuid, uuid, public.group_retos),
  public.groups_insert_reto(uuid, jsonb, integer), public.groups_sync_commitment_from_reto(uuid),
  public.groups_release_member_retos(uuid), public.groups_cantidad_target_on(public.group_retos, date)
  from public, anon, authenticated;

revoke execute on function
  public.create_group(text, text, text, text, jsonb, uuid),
  public.join_group(text, jsonb),
  public.add_group_reto(uuid, jsonb), public.set_group_reto(uuid, jsonb),
  public.archive_group_reto(uuid), public.link_group_reto(uuid, uuid),
  public.my_groups(), public.group_detail(uuid), public.group_board(uuid),
  public.group_wall(uuid, timestamptz, uuid, integer)
  from public, anon, authenticated;

grant execute on function
  public.create_group(text, text, text, text, jsonb, uuid),
  public.join_group(text, jsonb),
  public.add_group_reto(uuid, jsonb), public.set_group_reto(uuid, jsonb),
  public.archive_group_reto(uuid), public.link_group_reto(uuid, uuid),
  public.my_groups(), public.group_detail(uuid), public.group_board(uuid),
  public.group_wall(uuid, timestamptz, uuid, integer)
  to authenticated;

revoke execute on function public.group_invite_preview(text), public.group_invite_preview_for(text, uuid)
  from public, anon, authenticated;
grant execute on function public.group_invite_preview(text), public.group_invite_preview_for(text, uuid)
  to service_role;

revoke execute on function public.habit_group_reto(uuid) from public, anon, authenticated;
grant execute on function public.habit_group_link(uuid), public.habit_group_reto(uuid), public.group_proof_readable(text) to authenticated;
