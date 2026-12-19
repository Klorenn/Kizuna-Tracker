-- Local already applied 20261218180000 with an inline backfill. Put that same one-shot
-- backfill in public.groups_backfill_retos() so pgTAP can call the migration path.
-- Body matches the original INSERT … FROM public.groups / member-link backfill.

create or replace function public.groups_backfill_retos()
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
