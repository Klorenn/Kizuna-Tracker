-- Gift Plus with no end date. A NULL plus_grants.expires_at means "never expires" (chosen over 'infinity'
-- because JS Date.parse('infinity') is NaN and every TS reader would silently treat it as expired).
-- grant_plus keeps its (text, int, text) signature: p_months NULL = forever.
-- Stacking: a forever gift can go on top of timed ones (it supersedes them); while a forever gift is
-- active every new gift is refused with 'plus_forever_active' (revoke it first).

begin;

alter table public.plus_grants alter column expires_at drop not null;

create or replace function public.grant_plus(p_username text, p_months int, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_start timestamptz;
  v_id uuid;
begin
  select p.id into v_user from public.profiles p
    where p.username operator(extensions.=) lower(p_username)::extensions.citext and p.deleted_at is null;
  if v_user is null then
    raise exception 'user not found: %', p_username;
  end if;
  -- serialize concurrent gifts for the same user so the forever check and the stacking read stay consistent
  perform pg_advisory_xact_lock(hashtext('grant_plus:' || v_user::text));
  if exists (select 1 from public.plus_grants g where g.user_id = v_user and g.revoked_at is null and g.expires_at is null) then
    raise exception 'plus_forever_active';
  end if;
  if p_months is null then
    insert into public.plus_grants (user_id, expires_at, reason)
      values (v_user, null, p_reason)
      returning id into v_id;
    return v_id;
  end if;
  if p_months < 1 or p_months > 36 then
    raise exception 'months must be between 1 and 36';
  end if;
  select greatest(now(), coalesce(max(g.expires_at), now())) into v_start
    from public.plus_grants g
    where g.user_id = v_user and g.revoked_at is null and g.expires_at > now();
  insert into public.plus_grants (user_id, expires_at, reason)
    values (v_user, v_start + make_interval(months => p_months), p_reason)
    returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.grant_plus(text, int, text) from public, anon, authenticated;
grant execute on function public.grant_plus(text, int, text) to service_role;

create or replace function public.admin_stats()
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
    'plus_gifted', (select count(distinct user_id) from public.plus_grants
      where revoked_at is null and (expires_at is null or expires_at > now())),
    'feedback_new', (select count(*) from public.feedback where status = 'nuevo'),
    'errors_24h', (select coalesce(sum(count), 0) from public.client_errors where last_seen_at >= now() - interval '24 hours')
  );
$$;
revoke execute on function public.admin_stats() from public, anon, authenticated;
grant execute on function public.admin_stats() to service_role;

commit;
