-- Tighten group_retos quantity checks after 20261218180000 was already applied locally.
-- Whole numbers except km and custom, matching habits_quantity_whole. Pending cantidad rows
-- must carry display, glass_ml, and the custom label pairing, matching the live cantidad shape.

alter table public.group_retos drop constraint if exists group_retos_next_all_or_none;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'group_retos_quantity_whole'
      and conrelid = 'public.group_retos'::regclass
  ) then
    alter table public.group_retos
      add constraint group_retos_quantity_whole check (
        quantity_unit is null
        or quantity_unit in ('km', 'custom')
        or ((quantity_target is null or quantity_target = trunc(quantity_target))
            and (quantity_step is null or quantity_step = trunc(quantity_step)))
      );
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'group_retos_next_quantity_label_custom'
      and conrelid = 'public.group_retos'::regclass
  ) then
    alter table public.group_retos
      add constraint group_retos_next_quantity_label_custom check (
        next_quantity_unit is null
        or ((next_quantity_unit is not distinct from 'custom') = (next_quantity_label is not null))
      );
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'group_retos_next_quantity_whole'
      and conrelid = 'public.group_retos'::regclass
  ) then
    alter table public.group_retos
      add constraint group_retos_next_quantity_whole check (
        next_quantity_unit is null
        or next_quantity_unit in ('km', 'custom')
        or ((next_quantity_target is null or next_quantity_target = trunc(next_quantity_target))
            and (next_quantity_step is null or next_quantity_step = trunc(next_quantity_step)))
      );
  end if;
end $$;

alter table public.group_retos
  add constraint group_retos_next_all_or_none check (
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
  );
