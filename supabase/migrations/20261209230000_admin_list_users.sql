begin;

-- Admin "all users" list: newest first, one page at a time, with the full count on every row.
-- Same columns as admin_search_users; deleted accounts are included (the UI badges them).
create function public.admin_list_users(p_limit int, p_offset int)
returns table (
  id uuid,
  username text,
  display_name text,
  email text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  banned_until timestamptz,
  deleted_at timestamptz,
  total bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    p.username::text,
    coalesce(nullif(btrim(p.display_name), ''), p.first_name || ' ' || p.last_name),
    u.email::text,
    p.created_at,
    u.last_sign_in_at,
    u.banned_until,
    p.deleted_at,
    count(*) over ()
  from public.profiles p
  join auth.users u on u.id = p.id
  order by p.created_at desc, p.id
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke execute on function public.admin_list_users(int, int) from public, anon, authenticated;
grant execute on function public.admin_list_users(int, int) to service_role;

commit;
