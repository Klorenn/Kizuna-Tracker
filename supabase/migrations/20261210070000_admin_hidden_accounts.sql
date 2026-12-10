-- Admin-only "hidden account" flag (test/internal accounts). Separate from profiles.discoverable,
-- which is the user's own privacy switch. Hidden accounts: not suggested/searched (exact @usuario
-- still finds them, same rule as discoverable = false) and excluded from every admin_stats metric.
begin;

alter table public.profiles add column if not exists hidden_by_admin boolean not null default false;
-- No GRANT on purpose: profiles UPDATE/INSERT are column-scoped for authenticated, so only the
-- service role (admin panel) can write this column.

alter table public.admin_actions drop constraint if exists admin_actions_action_check;
alter table public.admin_actions add constraint admin_actions_action_check
  check (action in ('grant_plus', 'revoke_plus', 'suspend', 'unsuspend', 'delete_habit', 'update_settings', 'set_discoverable', 'set_hidden'));

-- Backfill: these were hidden by hand through discoverable; restore their own setting.
update public.profiles
  set hidden_by_admin = true, discoverable = true
  where username in ('kizuna_e2e', 'revisor_kizuna', 'alexsmith99');

-- discover_people: same as 0022 (latest definition) plus hidden_by_admin treated like discoverable = false.
create or replace function public.discover_people(
  p_query text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_path text,
  avatar_preset smallint,
  mutual_count integer,
  relation text,
  is_new boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_q text;
  v_fq text;
  v_limit integer := greatest(1, least(50, coalesce(p_limit, 20)));
  v_offset integer := greatest(0, least(1000, coalesce(p_offset, 0)));
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  v_q := pg_catalog.lower(pg_catalog.btrim(pg_catalog.regexp_replace(pg_catalog.btrim(coalesce(p_query, '')), '^@', '')));
  if v_q = '' then
    v_q := null;
  elsif pg_catalog.char_length(v_q) < 2 or pg_catalog.char_length(v_q) > 40 then
    raise exception 'invalid_query';
  end if;
  v_fq := case when v_q is null then null else public.discover_fold(v_q) end;

  -- the caller's own deleted profile gets nothing
  if not exists (select 1 from public.profiles me where me.id = v_uid and me.deleted_at is null) then
    return;
  end if;

  return query
  select
    p.id,
    p.username::text,
    p.display_name,
    p.avatar_path,
    p.avatar_preset,
    -- a hidden person (listed only for an exact @usuario) never discloses their friendships
    case when p.discoverable and not p.hidden_by_admin then m.n else 0 end,
    case
      when pr.requester_id = v_uid then 'outgoing'
      when pr.requester_id is not null then 'incoming'
      else 'none'
    end,
    p.created_at > pg_catalog.now() - interval '14 days'
  from public.profiles p
  left join lateral (
    select f.requester_id
    from public.friendships f
    where f.status = 'pending'
      and ((f.requester_id = v_uid and f.addressee_id = p.id) or (f.requester_id = p.id and f.addressee_id = v_uid))
    limit 1
  ) pr on true
  cross join lateral (
    -- people who are accepted friends of BOTH, not deleted and discoverable
    select pg_catalog.count(*)::integer as n
    from public.friendships fa
    join public.friendships fb
      on fb.status = 'accepted'
      and (case when fb.requester_id = v_uid then fb.addressee_id else fb.requester_id end)
        = (case when fa.requester_id = p.id then fa.addressee_id else fa.requester_id end)
      and (fb.requester_id = v_uid or fb.addressee_id = v_uid)
    join public.profiles mf
      on mf.id = (case when fa.requester_id = p.id then fa.addressee_id else fa.requester_id end)
      and mf.deleted_at is null
      and mf.discoverable
      and not mf.hidden_by_admin
    where fa.status = 'accepted'
      and (fa.requester_id = p.id or fa.addressee_id = p.id)
  ) m
  where p.deleted_at is null
    and p.id <> v_uid
    and not exists (
      select 1 from public.friendships af
      where af.status = 'accepted'
        and ((af.requester_id = v_uid and af.addressee_id = p.id) or (af.requester_id = p.id and af.addressee_id = v_uid))
    )
    and ((p.discoverable and not p.hidden_by_admin) or (v_q is not null and p.username::text = v_q))
    and (
      v_q is null
      or pg_catalog.starts_with(p.username::text, v_q)
      or pg_catalog.strpos(public.discover_fold(p.display_name), v_fq) > 0
    )
  order by
    (v_q is not null and p.username::text = v_q) desc,
    (case when p.discoverable and not p.hidden_by_admin then m.n else 0 end) desc,
    p.created_at desc,
    p.id
  limit v_limit offset v_offset;
end;
$$;
revoke execute on function public.discover_people(text, integer, integer) from public, anon;
grant execute on function public.discover_people(text, integer, integer) to authenticated;

-- admin_stats: same shape as 20261210010000 (latest), every people/activity metric skips hidden accounts.
create or replace function public.admin_stats()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  with vis as (select id from public.profiles where not hidden_by_admin)
  select jsonb_build_object(
    'users_total', (select count(*) from public.profiles where deleted_at is null and not hidden_by_admin),
    'users_new_7d', (select count(*) from public.profiles where deleted_at is null and not hidden_by_admin and created_at >= now() - interval '7 days'),
    'users_new_30d', (select count(*) from public.profiles where deleted_at is null and not hidden_by_admin and created_at >= now() - interval '30 days'),
    'users_deleted', (select count(*) from public.profiles where deleted_at is not null and not hidden_by_admin),
    'active_7d', (select count(distinct c.user_id) from public.checkins c join vis on vis.id = c.user_id
      where c.rejected_at is null and c.local_date >= current_date - 6),
    'checkins_daily', (
      select jsonb_agg(jsonb_build_object('date', d.day::text, 'count', coalesce(c.n, 0)) order by d.day)
      from (select (current_date - n)::date as day from generate_series(0, 13) as n) d
      left join (
        select k.local_date, count(*) as n
        from public.checkins k
        join vis on vis.id = k.user_id
        where k.rejected_at is null and k.local_date >= current_date - 13
        group by k.local_date
      ) c on c.local_date = d.day
    ),
    'subscriptions', coalesce((
      select jsonb_agg(jsonb_build_object('plan', s.plan, 'status', s.status, 'count', s.n) order by s.plan, s.status)
      from (
        select e.plan, e.status, count(*) as n
        from public.subscription_entitlements e
        join vis on vis.id = e.user_id
        group by e.plan, e.status
      ) s
    ), '[]'::jsonb),
    'plus_gifted', (select count(distinct g.user_id) from public.plus_grants g join vis on vis.id = g.user_id
      where g.revoked_at is null and (g.expires_at is null or g.expires_at > now())),
    'feedback_new', (select count(*) from public.feedback f join vis on vis.id = f.user_id where f.status = 'nuevo'),
    'errors_24h', (select coalesce(sum(e.count), 0) from public.client_errors e
      where e.last_seen_at >= now() - interval '24 hours'
        and (e.user_id is null or e.user_id in (select id from vis)))
  );
$$;
revoke execute on function public.admin_stats() from public, anon, authenticated;
grant execute on function public.admin_stats() to service_role;

commit;
