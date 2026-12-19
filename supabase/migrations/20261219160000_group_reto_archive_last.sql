-- Local already applied 20261219121500 and later files through 20261219151000.
-- Archiving a reto schedules archived_at for next Monday, and groups_reto_live stays
-- true until then. The last-reto guard must count retos that are not yet scheduled,
-- so a second archive in the same week cannot empty the group on Monday.
-- groups_reto_json also returns archivesFrom so the group page can hide Archivar reto
-- when only one reto would stay after Monday. Hosted has not applied this work.

create or replace function public.groups_reto_json(r public.group_retos, p_today date)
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

create or replace function public.archive_group_reto(p_reto_id uuid)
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

revoke execute on function public.groups_reto_json(public.group_retos, date) from public, anon, authenticated;
revoke execute on function public.archive_group_reto(uuid) from public, anon;
grant execute on function public.archive_group_reto(uuid) to authenticated;
