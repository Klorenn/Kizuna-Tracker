begin;
-- supabase/seed.sql loads local test users; these tests build their own fixtures inside
-- this transaction, so clear the seed first (rolled back at the end).
truncate public.profiles cascade;
delete from auth.users where email like '%@example.com';
create extension if not exists pgtap with schema extensions;
select plan(19);

-- Fixtures (all with a web push subscription unless noted):
--   01 on     Leer 07:30 pending, Correr 08:00 done today, Viejo 09:00 archived
--   02 off    notify_reminder off, Leer 07:30 pending
--   03 banned Leer 07:30 pending
--   04 none   no push channel, Leer 07:30 pending
--   05 mixed  only habits with their own time pending -> no daily reminder
--   06 plain  a pending habit without its own time -> daily reminder
insert into auth.users (id) values
  ('f1000000-0000-0000-0000-000000000001'), ('f1000000-0000-0000-0000-000000000002'),
  ('f1000000-0000-0000-0000-000000000004'), ('f1000000-0000-0000-0000-000000000005'),
  ('f1000000-0000-0000-0000-000000000006');
insert into auth.users (id, banned_until) values ('f1000000-0000-0000-0000-000000000003', now() + interval '1 day');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('f1000000-0000-0000-0000-000000000001', 'hr_on', 'H', 'On', '1990-01-01', now(), 'America/Santiago'),
  ('f1000000-0000-0000-0000-000000000002', 'hr_off', 'H', 'Off', '1990-01-01', now(), 'America/Santiago'),
  ('f1000000-0000-0000-0000-000000000003', 'hr_ban', 'H', 'Ban', '1990-01-01', now(), 'America/Santiago'),
  ('f1000000-0000-0000-0000-000000000004', 'hr_none', 'H', 'None', '1990-01-01', now(), 'America/Santiago'),
  ('f1000000-0000-0000-0000-000000000005', 'hr_mix', 'H', 'Mix', '1990-01-01', now(), 'America/Santiago'),
  ('f1000000-0000-0000-0000-000000000006', 'hr_plain', 'H', 'Plain', '1990-01-01', now(), 'America/Santiago');
update public.profiles set notify_reminder = false where id = 'f1000000-0000-0000-0000-000000000002';
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
select id, 'https://fcm.googleapis.com/fcm/send/' || id, 'k', 'a' from public.profiles
where id <> 'f1000000-0000-0000-0000-000000000004';
insert into public.habits (id, user_id, name, icon, frequency_type, requires_photo, visibility) values
  ('f2000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 'Leer', 'book', 'daily', false, 'friends'),
  ('f2000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000001', 'Correr', 'sneaker', 'daily', false, 'friends'),
  ('f2000000-0000-0000-0000-000000000003', 'f1000000-0000-0000-0000-000000000001', 'Viejo', 'book', 'daily', false, 'friends'),
  ('f2000000-0000-0000-0000-000000000004', 'f1000000-0000-0000-0000-000000000002', 'Leer', 'book', 'daily', false, 'friends'),
  ('f2000000-0000-0000-0000-000000000005', 'f1000000-0000-0000-0000-000000000003', 'Leer', 'book', 'daily', false, 'friends'),
  ('f2000000-0000-0000-0000-000000000006', 'f1000000-0000-0000-0000-000000000004', 'Leer', 'book', 'daily', false, 'friends'),
  ('f2000000-0000-0000-0000-000000000007', 'f1000000-0000-0000-0000-000000000005', 'Leer', 'book', 'daily', false, 'friends'),
  ('f2000000-0000-0000-0000-000000000008', 'f1000000-0000-0000-0000-000000000006', 'Leer', 'book', 'daily', false, 'friends');
insert into public.checkins (habit_id, user_id, local_date) values
  ('f2000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000001', (now() at time zone 'America/Santiago')::date);

-- ============================================================ column
select has_column('public', 'habits', 'reminder_time', 'habits.reminder_time exists');
select col_type_is('public', 'habits', 'reminder_time', 'time without time zone', 'it is a time of day');
select col_is_null('public', 'habits', 'reminder_time', 'and optional');
select ok(has_column_privilege('authenticated', 'public.habits', 'reminder_time', 'INSERT'), 'clients can set it on create');
select ok(has_column_privilege('authenticated', 'public.habits', 'reminder_time', 'UPDATE'), 'and on edit');

update public.habits set reminder_time = '07:30' where name = 'Leer' and user_id <> 'f1000000-0000-0000-0000-000000000006';
update public.habits set reminder_time = '08:00' where id = 'f2000000-0000-0000-0000-000000000002';
update public.habits set reminder_time = '09:00', archived_at = now() where id = 'f2000000-0000-0000-0000-000000000003';

-- ============================================================ habit_reminder_candidates
select ok(not has_function_privilege('authenticated', 'public.habit_reminder_candidates()', 'EXECUTE'), 'clients cannot list reminders');
select ok(not has_function_privilege('anon', 'public.habit_reminder_candidates()', 'EXECUTE'), 'nor anon');
select ok(has_function_privilege('service_role', 'public.habit_reminder_candidates()', 'EXECUTE'), 'the cron can');
select is((select array_agg(habit_id order by habit_id) from public.habit_reminder_candidates() where user_id = 'f1000000-0000-0000-0000-000000000001'),
  array['f2000000-0000-0000-0000-000000000001']::uuid[], 'only the pending, live habit with its own time (not done, not archived)');
select is((select row(habit_name, reminder_time, timezone)::text from public.habit_reminder_candidates() where user_id = 'f1000000-0000-0000-0000-000000000001'),
  row('Leer', '07:30:00'::time, 'America/Santiago')::text, 'with its name, time and the user''s timezone');
select ok(not exists (select 1 from public.habit_reminder_candidates() where user_id = 'f1000000-0000-0000-0000-000000000002'),
  'reminders off means no reminders at all');
select ok(not exists (select 1 from public.habit_reminder_candidates() where user_id = 'f1000000-0000-0000-0000-000000000003'),
  'a banned user gets none');
select ok(not exists (select 1 from public.habit_reminder_candidates() where user_id = 'f1000000-0000-0000-0000-000000000004'),
  'no push channel, no reminder');

-- ============================================================ the daily reminder skips habits with their own time
select is((select pending_today from public.reminder_candidates() where user_id = 'f1000000-0000-0000-0000-000000000005'), false,
  'only habits with their own time pending: the daily reminder has nothing to say');
select is((select pending_today from public.reminder_candidates() where user_id = 'f1000000-0000-0000-0000-000000000006'), true,
  'a pending habit without its own time keeps the daily reminder');
select is((select pending_today from public.reminder_candidates() where user_id = 'f1000000-0000-0000-0000-000000000001'), false,
  'Leer has its own time and Correr is done: no daily reminder for 01');

-- ============================================================ dedupe in notification_log
select lives_ok($$ insert into public.notification_log (user_id, kind, local_date)
  values ('f1000000-0000-0000-0000-000000000001', 'habit_reminder:f2000000-0000-0000-0000-000000000001', current_date) $$,
  'a habit reminder claims its own slot per habit and local day');
select throws_ok($$ insert into public.notification_log (user_id, kind, local_date)
  values ('f1000000-0000-0000-0000-000000000001', 'habit_reminder:f2000000-0000-0000-0000-000000000001', current_date) $$,
  '23505', null, 'once per habit per day');
select throws_ok($$ insert into public.notification_log (user_id, kind, local_date)
  values ('f1000000-0000-0000-0000-000000000001', 'habit_reminder:nope', current_date) $$,
  '23514', null, 'the kind carries a real habit id');

select * from finish();
rollback;
