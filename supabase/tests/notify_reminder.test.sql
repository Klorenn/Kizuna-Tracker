begin;
-- supabase/seed.sql loads local test users; these tests build their own fixtures inside
-- this transaction, so clear the seed first (rolled back at the end).
truncate public.profiles cascade;
delete from auth.users where email like '%@example.com';
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Fixtures: both have a push subscription and an open habit today.
--   01 on    notify_reminder default (true)
--   02 off   notify_reminder = false
insert into auth.users (id) values
  ('e1000000-0000-0000-0000-000000000001'),
  ('e1000000-0000-0000-0000-000000000002');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('e1000000-0000-0000-0000-000000000001', 'remind_on',  'R', 'On',  '1990-01-01', now(), 'America/Santiago'),
  ('e1000000-0000-0000-0000-000000000002', 'remind_off', 'R', 'Off', '1990-01-01', now(), 'America/Santiago');
update public.profiles set notify_reminder = false where id = 'e1000000-0000-0000-0000-000000000002';
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
  ('e1000000-0000-0000-0000-000000000001', 'https://fcm.googleapis.com/fcm/send/r1', 'k', 'a'),
  ('e1000000-0000-0000-0000-000000000002', 'https://fcm.googleapis.com/fcm/send/r2', 'k', 'a');

-- ============================================================ column
select has_column('public', 'profiles', 'notify_reminder', 'profiles.notify_reminder exists');
select col_not_null('public', 'profiles', 'notify_reminder', 'notify_reminder is not null');
select col_default_is('public', 'profiles', 'notify_reminder', 'true', 'the daily reminder defaults to on');
select ok(has_column_privilege('authenticated', 'public.profiles', 'notify_reminder', 'UPDATE'), 'clients can update notify_reminder');

-- ============================================================ reminder_candidates
select is((select array_agg(user_id order by user_id) from public.reminder_candidates()),
  array['e1000000-0000-0000-0000-000000000001']::uuid[],
  'a user who turned the daily reminder off is not a candidate');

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
select is((select count(*)::int from public.reminder_candidates()), 0, 'with both off nobody is a candidate');

update public.profiles set notify_reminder = true where id = 'e1000000-0000-0000-0000-000000000001';
select is((select array_agg(user_id order by user_id) from public.reminder_candidates()),
  array['e1000000-0000-0000-0000-000000000001']::uuid[],
  'turning it back on makes the user a candidate again');

select * from finish();
rollback;
