-- Daily reminder on/off.
--  1. profiles.notify_reminder (default true): the owner can turn the daily reminder off from
--     Ajustes, next to its time. Column-level UPDATE grant; the existing owner-only profiles
--     UPDATE policy keeps it to your own row.
--  2. reminder_candidates() skips users who turned it off (same signature, so the running app
--     keeps working while this is applied before the new code is deployed), and now also lists
--     app-only users (a device_push_tokens row, no web push subscription): they never got the
--     daily reminder before. notify() -> sendPush already delivers to both channels.
--     notification_targets (streak_risk / weekly_summary) already covered device tokens.
--     Banned accounts (auth.users.banned_until in the future) are skipped.
--  3. accept_invite() writes the inviter's invite_joined notification itself, in the same transaction
--     and only when the inviter<->joiner friendship becomes accepted (new row, or pending ->
--     accepted). The invite row lock serializes concurrent submits, so a double tap or a retry never
--     notifies twice and an unrelated friendship never counts. The app pushes it right after (the
--     reminders cron sweeps it otherwise). Same signature: the running app keeps working.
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
      -- a banned account (admin panel) gets no reminders while the ban lasts
      and not exists (select 1 from auth.users au where au.id = p.id and au.banned_until > pg_catalog.now())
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

create or replace function public.accept_invite(p_code text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_invite public.invites%rowtype;
  v_friendship public.friendships%rowtype;
  v_joined boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  select i.* into v_invite
  from public.invites i
  join public.profiles p on p.id = i.inviter_id and p.deleted_at is null
  where i.code = p_code
  for update of i;
  if not found then
    raise exception 'invite_not_found';
  end if;
  if v_invite.expires_at <= now() or v_invite.uses >= 20 then
    raise exception 'invite_expired';
  end if;
  if v_invite.inviter_id = v_uid then
    raise exception 'invite_self';
  end if;

  select f.* into v_friendship
  from public.friendships f
  where least(f.requester_id, f.addressee_id) = least(v_uid, v_invite.inviter_id)
    and greatest(f.requester_id, f.addressee_id) = greatest(v_uid, v_invite.inviter_id)
  for update;
  if not found then
    insert into public.friendships (requester_id, addressee_id, status)
    values (v_invite.inviter_id, v_uid, 'accepted');
    update public.invites set uses = uses + 1 where id = v_invite.id;
    v_joined := true;
  elsif v_friendship.status = 'pending' then
    update public.friendships set status = 'accepted' where id = v_friendship.id;
    update public.invites set uses = uses + 1 where id = v_invite.id;
    v_joined := true;
  end if;
  if v_joined then
    insert into public.notifications (user_id, type, payload)
    select v_invite.inviter_id, 'invite_joined',
      pg_catalog.jsonb_build_object('from_id', p.id, 'from_username', p.username::text, 'from_name', p.display_name)
    from public.profiles p
    where p.id = v_uid;
  end if;
  return v_invite.inviter_id;
end;
$$;


commit;
