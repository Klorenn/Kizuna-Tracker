-- Public groups (Task 9 of docs/superpowers/plans/2026-12-18-grupos-retos-publicos.md).
-- 20261218200000 would sort before already-applied 20261219160000, so this file uses a
-- timestamp after 20261219160000. Existing groups stay private. New groups stay private
-- until an admin calls set_group_visibility. Non-members still get group_not_found from
-- group_detail, group_board and group_wall, even when the group is public.
-- Explore and preview return id, name, icon, color, description, retos, member_count, full.
-- Never member names. Photos stay members-only.

-- ================================================================== 1. visibility
alter table public.groups
  add column visibility text not null default 'private'
  constraint groups_visibility_check check (visibility in ('private', 'public'));

create index groups_public_live_idx on public.groups (name)
  where visibility = 'public' and archived_at is null;

-- clients still have no grant on groups; say it again after the new column
revoke all on public.groups from public, anon, authenticated;

-- ================================================================== 2. set_group_visibility
create function public.set_group_visibility(p_group_id uuid, p_visibility text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.groups_actor();
  g public.groups;
begin
  if p_visibility is null or p_visibility not in ('private', 'public') then
    raise exception 'invalid_group';
  end if;
  g := public.groups_lock_admin(v_uid, p_group_id);
  update public.groups x set visibility = p_visibility where x.id = g.id;
end;
$$;

-- ================================================================== 3. explore / preview
create function public.explore_groups(
  p_query text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  name text,
  icon text,
  color text,
  description text,
  retos jsonb,
  member_count integer,
  full boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.groups_actor();
  v_q text;
  v_fq text;
  v_limit integer := greatest(1, least(50, coalesce(p_limit, 20)));
  v_offset integer := greatest(0, least(1000, coalesce(p_offset, 0)));
begin
  v_q := pg_catalog.btrim(coalesce(p_query, ''));
  if v_q = '' then
    v_q := null;
  elsif pg_catalog.char_length(v_q) > 40 then
    raise exception 'invalid_query';
  else
    v_fq := public.discover_fold(v_q);
  end if;

  return query
  select g.id, g.name, g.icon, g.color, g.description,
         coalesce((
           select pg_catalog.jsonb_agg(public.groups_reto_json(r, (pg_catalog.now() at time zone g.timezone)::date)
                                       order by r.sort_order, r.created_at, r.id)
           from public.group_retos r
           where r.group_id = g.id and public.groups_reto_live(r.archived_at)
         ), '[]'::jsonb),
         n.c,
         n.c >= 50
  from public.groups g
  cross join lateral (
    select pg_catalog.count(*)::int as c
    from public.group_members m
    where m.group_id = g.id and m.left_at is null
  ) n
  where g.visibility = 'public'
    and g.archived_at is null
    and (v_q is null or pg_catalog.strpos(public.discover_fold(g.name), v_fq) > 0)
  order by n.c desc, g.name, g.id
  limit v_limit offset v_offset;
end;
$$;

create function public.group_public_preview(p_group_id uuid)
returns table (
  id uuid,
  name text,
  icon text,
  color text,
  description text,
  retos jsonb,
  member_count integer,
  full boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.groups_actor();
begin
  return query
  select g.id, g.name, g.icon, g.color, g.description,
         coalesce((
           select pg_catalog.jsonb_agg(public.groups_reto_json(r, (pg_catalog.now() at time zone g.timezone)::date)
                                       order by r.sort_order, r.created_at, r.id)
           from public.group_retos r
           where r.group_id = g.id and public.groups_reto_live(r.archived_at)
         ), '[]'::jsonb),
         n.c,
         n.c >= 50
  from public.groups g
  cross join lateral (
    select pg_catalog.count(*)::int as c
    from public.group_members m
    where m.group_id = g.id and m.left_at is null
  ) n
  where g.id = p_group_id
    and g.visibility = 'public'
    and g.archived_at is null;

  if not found then
    raise exception 'group_not_found';
  end if;
end;
$$;

-- ================================================================== 4. join_public_group
-- Same caps and link rules as join_group. Rate-limited like invite joins. Lock order:
-- profile, then group, then habit, then member. No invite row.
create function public.join_public_group(p_group_id uuid, p_links jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.groups_actor();
  g public.groups;
  v_on date;
  v_name text;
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

  if p_group_id is null then
    insert into public.group_join_attempts (user_id) values (v_uid);
    return null;
  end if;

  select x.* into g from public.groups x where x.id = p_group_id for update;
  if not found or g.visibility is distinct from 'public' or g.archived_at is not null then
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

-- ================================================================== 5. grants
revoke execute on function
  public.set_group_visibility(uuid, text),
  public.explore_groups(text, integer, integer),
  public.group_public_preview(uuid),
  public.join_public_group(uuid, jsonb)
  from public, anon, authenticated;

grant execute on function
  public.set_group_visibility(uuid, text),
  public.explore_groups(text, integer, integer),
  public.group_public_preview(uuid),
  public.join_public_group(uuid, jsonb)
  to authenticated;
