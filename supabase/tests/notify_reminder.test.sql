begin;
-- supabase/seed.sql loads local test users; these tests build their own fixtures inside
-- this transaction, so clear the seed first (rolled back at the end).
truncate public.profiles cascade;
delete from auth.users where email like '%@example.com';
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Fixtures:
--   01 on      web push subscription, notify_reminder default (true)
--   02 off     web push subscription, notify_reminder = false
--   03 app     only an app device token (Expo), reminder on
--   04 appoff  only an app device token, reminder off
--   05 none    no push channel at all
insert into auth.users (id) values
  ('e1000000-0000-0000-0000-000000000001'),
  ('e1000000-0000-0000-0000-000000000002'),
  ('e1000000-0000-0000-0000-000000000003'),
  ('e1000000-0000-0000-0000-000000000004'),
  ('e1000000-0000-0000-0000-000000000005');
insert into auth.users (id, banned_until) values ('e1000000-0000-0000-0000-000000000006', now() + interval '1 day');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('e1000000-0000-0000-0000-000000000001', 'remind_on',  'R', 'On',  '1990-01-01', now(), 'America/Santiago'),
  ('e1000000-0000-0000-0000-000000000002', 'remind_off', 'R', 'Off', '1990-01-01', now(), 'America/Santiago'),
  ('e1000000-0000-0000-0000-000000000003', 'remind_app', 'R', 'App', '1990-01-01', now(), 'America/Santiago'),
  ('e1000000-0000-0000-0000-000000000004', 'remind_apx', 'R', 'Apx', '1990-01-01', now(), 'America/Santiago'),
  ('e1000000-0000-0000-0000-000000000005', 'remind_non', 'R', 'Non', '1990-01-01', now(), 'America/Santiago'),
  ('e1000000-0000-0000-0000-000000000006', 'remind_ban', 'R', 'Ban', '1990-01-01', now(), 'America/Santiago');
update public.profiles set notify_reminder = false where id = 'e1000000-0000-0000-0000-000000000004';
insert into public.device_push_tokens (user_id, token) values
  ('e1000000-0000-0000-0000-000000000003', 'ExponentPushToken[reminderapp000001]'),
  ('e1000000-0000-0000-0000-000000000004', 'ExponentPushToken[reminderapp000002]');
update public.profiles set notify_reminder = false where id = 'e1000000-0000-0000-0000-000000000002';
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
  ('e1000000-0000-0000-0000-000000000001', 'https://fcm.googleapis.com/fcm/send/r1', 'k', 'a'),
  ('e1000000-0000-0000-0000-000000000002', 'https://fcm.googleapis.com/fcm/send/r2', 'k', 'a'),
  ('e1000000-0000-0000-0000-000000000006', 'https://fcm.googleapis.com/fcm/send/r6', 'k', 'a');

-- ============================================================ column
select has_column('public', 'profiles', 'notify_reminder', 'profiles.notify_reminder exists');
select col_not_null('public', 'profiles', 'notify_reminder', 'notify_reminder is not null');
select col_default_is('public', 'profiles', 'notify_reminder', 'true', 'the daily reminder defaults to on');
select ok(has_column_privilege('authenticated', 'public.profiles', 'notify_reminder', 'UPDATE'), 'clients can update notify_reminder');

-- ============================================================ reminder_candidates
select ok(exists (select 1 from public.reminder_candidates() where user_id = 'e1000000-0000-0000-0000-000000000001'),
  'a web push user with the reminder on is a candidate');
select ok(not exists (select 1 from public.reminder_candidates() where user_id = 'e1000000-0000-0000-0000-000000000002'),
  'a user who turned the daily reminder off is not a candidate');
select ok(exists (select 1 from public.reminder_candidates() where user_id = 'e1000000-0000-0000-0000-000000000003'),
  'an app-only user (device token, no web push) is a candidate');
select ok(not exists (select 1 from public.reminder_candidates() where user_id = 'e1000000-0000-0000-0000-000000000004'),
  'an app-only user with the reminder off is not');
select ok(not exists (select 1 from public.reminder_candidates() where user_id = 'e1000000-0000-0000-0000-000000000005'),
  'a user with no push channel is not');
select ok(not exists (select 1 from public.reminder_candidates() where user_id = 'e1000000-0000-0000-0000-000000000006'),
  'a banned user gets no reminder while the ban lasts');

-- ============================================================ RLS: only your own flag
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
update public.profiles set notify_reminder = false where id = 'e1000000-0000-0000-0000-000000000001';
update public.profiles set notify_reminder = true where id = 'e1000000-0000-0000-0000-000000000002';
reset role;
select is((select notify_reminder from public.profiles where id = 'e1000000-0000-0000-0000-000000000001'), false,
  'the owner turned their daily reminder off');
select is((select notify_reminder from public.profiles where id = 'e1000000-0000-0000-0000-000000000002'), false,
  'nobody can turn on someone else''s reminder');
select is((select array_agg(user_id order by user_id) from public.reminder_candidates()),
  array['e1000000-0000-0000-0000-000000000003']::uuid[],
  'with both web users off only the app user is left');

update public.profiles set notify_reminder = true where id = 'e1000000-0000-0000-0000-000000000001';
select ok(exists (select 1 from public.reminder_candidates() where user_id = 'e1000000-0000-0000-0000-000000000001'),
  'turning it back on makes the user a candidate again');

select * from finish();
rollback;
