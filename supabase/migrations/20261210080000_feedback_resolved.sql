-- Reports can be marked as solved (archived out of the inbox) and reopened. Independent of
-- feedback.status. Written only by the admin panel through the service role.
begin;

alter table public.feedback
  add column if not exists resolved_at timestamptz,
  add column if not exists resolved_by uuid references auth.users(id) on delete set null;

create index if not exists feedback_pending_created_idx
  on public.feedback (created_at desc) where resolved_at is null;
create index if not exists feedback_resolved_at_idx
  on public.feedback (resolved_at desc) where resolved_at is not null;

-- No client write grants: authenticated keeps select only (table-level, from the feedback migration).

-- admin_stats: verbatim from 20261210070000 (hidden-accounts vis join); only feedback_new
-- changes: solved reports no longer count as pending.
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
    'feedback_new', (select count(*) from public.feedback f join vis on vis.id = f.user_id where f.status = 'nuevo' and f.resolved_at is null),
    'errors_24h', (select coalesce(sum(e.count), 0) from public.client_errors e
      where e.last_seen_at >= now() - interval '24 hours'
        and (e.user_id is null or e.user_id in (select id from vis)))
  );
$$;
revoke execute on function public.admin_stats() from public, anon, authenticated;
grant execute on function public.admin_stats() to service_role;

commit;
