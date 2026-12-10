-- Daily reminder on/off.
--  1. profiles.notify_reminder (default true): the owner can turn the daily reminder off from
--     Ajustes, next to its time. Column-level UPDATE grant; the existing owner-only profiles
--     UPDATE policy keeps it to your own row.
--  2. reminder_candidates() skips users who turned it off (same signature, so the running app
--     keeps working while this is applied before the new code is deployed), and now also lists
--     app-only users (a device_push_tokens row, no web push subscription): they never got the
--     daily reminder before. notify() -> sendPush already delivers to both channels.
--     notification_targets (streak_risk / weekly_summary) already covered device tokens.
-- Idempotent: safe to run twice.
begin;

alter table public.profiles add column if not exists notify_reminder boolean not null default true;
grant update (notify_reminder) on public.profiles to authenticated;

create or replace function public.reminder_candidates()
returns table (user_id uuid, timezone text, reminder_time time, pending_today boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with u as (
    select p.id, p.timezone, p.reminder_time, (pg_catalog.now() at time zone p.timezone)::date as today
    from public.profiles p
    where p.deleted_at is null
      and p.notify_reminder
      and (
        exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
        or exists (select 1 from public.device_push_tokens d where d.user_id = p.id)
      )
  )
  select u.id, u.timezone, u.reminder_time,
    exists (
      select 1 from public.habits h
      where h.user_id = u.id
        and h.archived_at is null
        and not exists (
          select 1 from public.checkins c
          where c.habit_id = h.id and c.local_date = u.today and c.rejected_at is null
        )
        and (
          h.frequency_type <> 'weekly'
          or (
            select count(*) from public.checkins c
            where c.habit_id = h.id and c.rejected_at is null
              and c.local_date between u.today - (extract(isodow from u.today)::int - 1)
                                   and u.today - (extract(isodow from u.today)::int - 1) + 6
          ) < coalesce(h.target_per_week, 1)
        )
    )
  from u
  order by u.id;
$$;
revoke execute on function public.reminder_candidates() from public, anon, authenticated;
grant execute on function public.reminder_candidates() to service_role;

commit;
