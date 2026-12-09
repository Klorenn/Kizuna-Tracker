-- Admin panel: action audit log, aggregate stats, user search over auth.users and
-- session revocation. Everything here is service-role only.

begin;

create table public.admin_actions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users (id) on delete cascade,
  target_user_id uuid not null references auth.users (id) on delete cascade,
  action text not null check (action in ('grant_plus', 'revoke_plus', 'suspend', 'unsuspend')),
  detail text check (detail is null or char_length(detail) <= 200),
  created_at timestamptz not null default now()
);
create index admin_actions_target_idx on public.admin_actions (target_user_id, created_at desc);
create index admin_actions_created_idx on public.admin_actions (created_at desc);

alter table public.admin_actions enable row level security; -- no policies: service role only
revoke all on public.admin_actions from public, anon, authenticated;
grant all on public.admin_actions to service_role;

create index checkins_local_date_idx on public.checkins (local_date);

create function public.admin_stats()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'users_total', (select count(*) from public.profiles where deleted_at is null),
    'users_new_7d', (select count(*) from public.profiles where deleted_at is null and created_at >= now() - interval '7 days'),
    'users_new_30d', (select count(*) from public.profiles where deleted_at is null and created_at >= now() - interval '30 days'),
    'users_deleted', (select count(*) from public.profiles where deleted_at is not null),
    'active_7d', (select count(distinct user_id) from public.checkins where rejected_at is null and local_date >= current_date - 6),
    'checkins_daily', (
      select jsonb_agg(jsonb_build_object('date', d.day::text, 'count', coalesce(c.n, 0)) order by d.day)
      from (select (current_date - n)::date as day from generate_series(0, 13) as n) d
      left join (
        select local_date, count(*) as n
        from public.checkins
        where rejected_at is null and local_date >= current_date - 13
        group by local_date
      ) c on c.local_date = d.day
    ),
    'subscriptions', coalesce((
      select jsonb_agg(jsonb_build_object('plan', s.plan, 'status', s.status, 'count', s.n) order by s.plan, s.status)
      from (
        select plan, status, count(*) as n
        from public.subscription_entitlements
        group by plan, status
      ) s
    ), '[]'::jsonb),
    'plus_gifted', (select count(distinct user_id) from public.plus_grants where revoked_at is null and expires_at > now()),
    'feedback_new', (select count(*) from public.feedback where status = 'nuevo'),
    'errors_24h', (select coalesce(sum(count), 0) from public.client_errors where last_seen_at >= now() - interval '24 hours')
  );
$$;

create function public.admin_search_users(p_query text)
returns table (
  id uuid,
  username text,
  display_name text,
  email text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  banned_until timestamptz,
  deleted_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  with pat as (
    select
      btrim(coalesce(p_query, '')) as raw,
      '%' || replace(replace(replace(btrim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern
    where char_length(btrim(coalesce(p_query, ''))) >= 2
  )
  select
    p.id,
    p.username::text,
    coalesce(nullif(btrim(p.display_name), ''), p.first_name || ' ' || p.last_name),
    u.email::text,
    p.created_at,
    u.last_sign_in_at,
    u.banned_until,
    p.deleted_at
  from pat
  join public.profiles p on true
  join auth.users u on u.id = p.id
  where p.username::text ilike pat.pattern
    or (p.first_name || ' ' || p.last_name) ilike pat.pattern
    or p.display_name ilike pat.pattern
    or u.email ilike pat.pattern
  order by (lower(p.username::text) = lower(pat.raw)) desc, p.created_at desc
  limit 50;
$$;

create function public.admin_revoke_sessions(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.sessions where user_id = p_user;
$$;

revoke execute on function public.admin_stats() from public, anon, authenticated;
revoke execute on function public.admin_search_users(text) from public, anon, authenticated;
revoke execute on function public.admin_revoke_sessions(uuid) from public, anon, authenticated;
grant execute on function public.admin_stats() to service_role;
grant execute on function public.admin_search_users(text) to service_role;
grant execute on function public.admin_revoke_sessions(uuid) to service_role;

commit;
