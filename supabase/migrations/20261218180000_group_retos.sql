-- Group retos (Task 2 of docs/superpowers/plans/2026-12-18-grupos-retos-publicos.md).
-- Tables and backfill only. RPCs stay on groups.commitment_* until the next migration.
-- Existing groups keep those columns so a rollback of the app is possible.
--
-- Clients still cannot read or write these tables: RLS on, no policy, no grant for anon or
-- authenticated. Same wall as 0023. Old create_group / join_group / set_group_commitment keep
-- writing groups and group_members; AFTER triggers copy that commitment onto group_retos and
-- group_member_retos until the reto RPCs land. Task 3 must drop those triggers.

-- ================================================================== 1. tables
create table public.group_retos (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id),
  kind text not null constraint group_retos_kind_check check (kind in ('marca', 'cantidad')),
  name text not null constraint group_retos_name_len check (char_length(name) between 1 and 40),
  icon text not null constraint group_retos_icon_shape check (icon ~ '^[a-z][a-z0-9-]{0,31}$'),
  target_per_week int constraint group_retos_target_range check (target_per_week between 1 and 7),
  requires_photo boolean not null default false,
  approvals_needed int not null default 1
    constraint group_retos_approvals_range check (approvals_needed between 1 and 10),
  quantity_unit text
    constraint group_retos_quantity_unit_check check (quantity_unit in ('ml', 'steps', 'km', 'times', 'minutes', 'custom')),
  quantity_label text
    constraint group_retos_quantity_label_len check (char_length(quantity_label) between 1 and 12),
  quantity_target numeric(10, 2)
    constraint group_retos_quantity_target_range check (quantity_target > 0 and quantity_target <= 100000),
  quantity_step numeric(10, 2)
    constraint group_retos_quantity_step_range check (quantity_step > 0),
  quantity_display text
    constraint group_retos_quantity_display_check check (quantity_display in ('base', 'glasses')),
  glass_ml int
    constraint group_retos_glass_ml_range check (glass_ml between 50 and 1000),
  archived_at timestamptz,
  next_name text constraint group_retos_next_name_len check (char_length(next_name) between 1 and 40),
  next_icon text constraint group_retos_next_icon_shape check (next_icon ~ '^[a-z][a-z0-9-]{0,31}$'),
  next_target_per_week int constraint group_retos_next_target_range check (next_target_per_week between 1 and 7),
  next_requires_photo boolean,
  next_approvals_needed int
    constraint group_retos_next_approvals_range check (next_approvals_needed between 1 and 10),
  next_quantity_unit text
    constraint group_retos_next_quantity_unit_check
    check (next_quantity_unit in ('ml', 'steps', 'km', 'times', 'minutes', 'custom')),
  next_quantity_label text
    constraint group_retos_next_quantity_label_len check (char_length(next_quantity_label) between 1 and 12),
  next_quantity_target numeric(10, 2)
    constraint group_retos_next_quantity_target_range
    check (next_quantity_target > 0 and next_quantity_target <= 100000),
  next_quantity_step numeric(10, 2)
    constraint group_retos_next_quantity_step_range check (next_quantity_step > 0),
  next_quantity_display text
    constraint group_retos_next_quantity_display_check check (next_quantity_display in ('base', 'glasses')),
  next_glass_ml int
    constraint group_retos_next_glass_ml_range check (next_glass_ml between 50 and 1000),
  next_effective_from date,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  constraint group_retos_kind_shape check (
    (
      kind = 'marca'
      and target_per_week is not null
      and quantity_unit is null
      and quantity_label is null
      and quantity_target is null
      and quantity_step is null
      and quantity_display is null
      and glass_ml is null
    ) or (
      kind = 'cantidad'
      and requires_photo = false
      and target_per_week is null
      and quantity_unit is not null
      and quantity_target is not null
      and quantity_step is not null
      and quantity_display is not null
      and glass_ml is not null
    )
  ),
  constraint group_retos_quantity_label_custom check (
    quantity_unit is null
    or ((quantity_unit is not distinct from 'custom') = (quantity_label is not null))
  ),
  constraint group_retos_quantity_step_le_target check (
    quantity_step is null or quantity_target is null or quantity_step <= quantity_target
  ),
  constraint group_retos_quantity_glasses check (
    quantity_display is null
    or quantity_display = 'base'
    or quantity_unit is not distinct from 'ml'
  ),
  -- whole numbers except for km and custom units, same rule as habits_quantity_whole
  constraint group_retos_quantity_whole check (
    quantity_unit is null
    or quantity_unit in ('km', 'custom')
    or ((quantity_target is null or quantity_target = trunc(quantity_target))
        and (quantity_step is null or quantity_step = trunc(quantity_step)))
  ),
  constraint group_retos_next_quantity_label_custom check (
    next_quantity_unit is null
    or ((next_quantity_unit is not distinct from 'custom') = (next_quantity_label is not null))
  ),
  constraint group_retos_next_quantity_whole check (
    next_quantity_unit is null
    or next_quantity_unit in ('km', 'custom')
    or ((next_quantity_target is null or next_quantity_target = trunc(next_quantity_target))
        and (next_quantity_step is null or next_quantity_step = trunc(next_quantity_step)))
  ),
  constraint group_retos_next_all_or_none check (
    (next_name is null) = (next_icon is null)
    and (next_name is null) = (next_effective_from is null)
    and (
      next_name is null
      or (
        kind = 'marca'
        and next_target_per_week is not null
        and next_requires_photo is not null
        and next_quantity_unit is null
        and next_quantity_target is null
        and next_quantity_step is null
        and next_quantity_display is null
        and next_glass_ml is null
        and next_quantity_label is null
      )
      or (
        kind = 'cantidad'
        and next_target_per_week is null
        and next_requires_photo is not distinct from false
        and next_quantity_unit is not null
        and next_quantity_target is not null
        and next_quantity_step is not null
        and next_quantity_display is not null
        and next_glass_ml is not null
      )
    )
  )
);
create index group_retos_group_id_idx on public.group_retos (group_id);
create index group_retos_live_group_idx on public.group_retos (group_id) where archived_at is null;

create table public.group_member_retos (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.group_members (id),
  reto_id uuid not null references public.group_retos (id),
  habit_id uuid references public.habits (id) on delete set null,
  is_live boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index group_member_retos_live_member_key
  on public.group_member_retos (reto_id, member_id) where is_live;
create unique index group_member_retos_live_habit_key
  on public.group_member_retos (habit_id) where is_live and habit_id is not null;
create index group_member_retos_member_id_idx on public.group_member_retos (member_id);
create index group_member_retos_reto_id_idx on public.group_member_retos (reto_id);
create index group_member_retos_habit_id_idx on public.group_member_retos (habit_id) where habit_id is not null;

alter table public.group_retos enable row level security;
alter table public.group_member_retos enable row level security;
revoke all on public.group_retos, public.group_member_retos from public, anon, authenticated;

create trigger group_retos_forbid_deleted_actor before insert or update or delete on public.group_retos
  for each statement execute function public.forbid_deleted_actor();
create trigger group_member_retos_forbid_deleted_actor before insert or update or delete on public.group_member_retos
  for each statement execute function public.forbid_deleted_actor();

-- ================================================================== 2. keep old writes mirrored until Task 3
create function public.groups_sync_reto_from_commitment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_live int;
  v_reto uuid;
begin
  if tg_op = 'INSERT' then
    insert into public.group_retos (
      group_id, kind, name, icon, target_per_week, requires_photo, approvals_needed,
      next_name, next_icon, next_target_per_week, next_requires_photo, next_approvals_needed,
      next_effective_from, sort_order
    ) values (
      new.id, 'marca', new.commitment_name, new.commitment_icon, new.target_per_week, new.requires_photo, 1,
      new.next_commitment_name, new.next_commitment_icon, new.next_target_per_week, new.next_requires_photo,
      case when new.next_commitment_name is not null then 1 end,
      new.next_effective_from, 0
    );
    return new;
  end if;

  select pg_catalog.count(*)::int into v_live
  from public.group_retos r
  where r.group_id = new.id and r.archived_at is null;
  if v_live <> 1 then
    return new;
  end if;
  select r.id into v_reto
  from public.group_retos r
  where r.group_id = new.id and r.archived_at is null and r.kind = 'marca';
  if v_reto is null then
    return new;
  end if;
  update public.group_retos r
  set name = new.commitment_name,
      icon = new.commitment_icon,
      target_per_week = new.target_per_week,
      requires_photo = new.requires_photo,
      next_name = new.next_commitment_name,
      next_icon = new.next_commitment_icon,
      next_target_per_week = new.next_target_per_week,
      next_requires_photo = new.next_requires_photo,
      next_approvals_needed = case when new.next_commitment_name is not null then 1 end,
      next_effective_from = new.next_effective_from
  where r.id = v_reto;
  return new;
end;
$$;

create function public.groups_sync_member_reto_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reto uuid;
begin
  select r.id into v_reto
  from public.group_retos r
  where r.group_id = new.group_id and r.archived_at is null and r.kind = 'marca'
  order by r.sort_order, r.created_at, r.id
  limit 1;
  if v_reto is null then
    return new;
  end if;

  if new.habit_id is null then
    update public.group_member_retos l
    set habit_id = null, is_live = false
    where l.member_id = new.id and l.reto_id = v_reto and l.is_live;
    return new;
  end if;

  update public.group_member_retos l
  set habit_id = new.habit_id, is_live = new.is_live
  where l.member_id = new.id and l.reto_id = v_reto;
  if not found then
    insert into public.group_member_retos (member_id, reto_id, habit_id, is_live)
    values (new.id, v_reto, new.habit_id, new.is_live);
  end if;
  return new;
end;
$$;

create trigger groups_sync_reto_from_commitment
  after insert or update of commitment_name, commitment_icon, target_per_week, requires_photo,
    next_commitment_name, next_commitment_icon, next_target_per_week, next_requires_photo, next_effective_from
  on public.groups
  for each row execute function public.groups_sync_reto_from_commitment();

create trigger group_members_sync_reto_link
  after insert or update of habit_id, is_live
  on public.group_members
  for each row execute function public.groups_sync_member_reto_link();

revoke execute on function public.groups_sync_reto_from_commitment(), public.groups_sync_member_reto_link()
  from public, anon, authenticated;

-- ================================================================== 3. backfill existing groups
-- The pgTAP calls this same function after inserting an old-shaped group with the sync
-- triggers off. Keep the body identical to the original one-shot INSERT.
create function public.groups_backfill_retos()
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
  where not exists (select 1 from public.group_retos r where r.group_id = g.id);

  insert into public.group_member_retos (member_id, reto_id, habit_id, is_live)
  select m.id, r.id, m.habit_id, m.is_live
  from public.group_members m
  join public.group_retos r on r.group_id = m.group_id and r.kind = 'marca' and r.archived_at is null
  where m.habit_id is not null
    and not exists (
      select 1 from public.group_member_retos l
      where l.member_id = m.id and l.reto_id = r.id
    );
end;
$$;

revoke execute on function public.groups_backfill_retos() from public, anon, authenticated;

select public.groups_backfill_retos();
