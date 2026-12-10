begin;
-- supabase/seed.sql loads local test users; these tests build their own fixtures inside
-- this transaction, so clear the seed first (rolled back at the end).
truncate public.profiles cascade;
delete from auth.users where email like '%@example.com';
create extension if not exists pgtap with schema extensions;
select plan(62);

-- Every profile is in UTC so "today" is current_date in the server clock.
-- Fixtures:
--   01 free  Leer (streak 8, missed yesterday), Correr (streak 3, missed yesterday),
--            Yoga (weekdays without yesterday's weekday: rests yesterday), Nuevo (no streak, missed)
--   02 plus  (forever gift) Leer + Correr, both missed yesterday
--   03 reminders: Libre (weekdays without today) and Hoy (weekdays with today), both pending
insert into auth.users (id) values
  ('f5000000-0000-0000-0000-000000000001'), ('f5000000-0000-0000-0000-000000000002'),
  ('f5000000-0000-0000-0000-000000000003');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('f5000000-0000-0000-0000-000000000001', 'sf_free', 'S', 'Free', '1990-01-01', now(), 'UTC'),
  ('f5000000-0000-0000-0000-000000000002', 'sf_plus', 'S', 'Plus', '1990-01-01', now(), 'UTC'),
  ('f5000000-0000-0000-0000-000000000003', 'sf_rem', 'S', 'Rem', '1990-01-01', now(), 'UTC');
insert into public.plus_grants (user_id, expires_at, reason) values
  ('f5000000-0000-0000-0000-000000000002', null, 'test');

-- ============================================================ habits.weekdays
select has_column('public', 'habits', 'weekdays', 'habits.weekdays exists');
select col_type_is('public', 'habits', 'weekdays', 'smallint[]', 'it is a smallint array of ISO weekdays');
select col_is_null('public', 'habits', 'weekdays', 'null = every day');
select ok(has_column_privilege('authenticated', 'public.habits', 'weekdays', 'INSERT'), 'clients set it on create');
select ok(has_column_privilege('authenticated', 'public.habits', 'weekdays', 'UPDATE'), 'and on edit');

select throws_ok(
  $$insert into public.habits (user_id, name, icon, frequency_type, target_per_week, weekdays)
    values ('f5000000-0000-0000-0000-000000000001', 'X', 'book', 'weekly', 3, '{1,2}')$$,
  '23514', null, 'a weekly habit carries no weekdays');
select throws_ok(
  $$insert into public.habits (user_id, name, icon, frequency_type, weekdays)
    values ('f5000000-0000-0000-0000-000000000001', 'X', 'book', 'daily', '{}')$$,
  '23514', null, 'at least one day');
select throws_ok(
  $$insert into public.habits (user_id, name, icon, frequency_type, weekdays)
    values ('f5000000-0000-0000-0000-000000000001', 'X', 'book', 'daily', '{0,8}')$$,
  '23514', null, 'only ISO weekdays 1..7');
select throws_ok(
  $$insert into public.habits (user_id, name, icon, frequency_type, weekdays)
    values ('f5000000-0000-0000-0000-000000000001', 'X', 'book', 'daily', '{1,1,3}')$$,
  '23514', null, 'no repeated days');
select lives_ok(
  $$insert into public.habits (id, user_id, name, icon, frequency_type, weekdays)
    values ('f6000000-0000-0000-0000-0000000000ff', 'f5000000-0000-0000-0000-000000000001', 'LMV', 'book', 'daily', '{1,3,5}')$$,
  'a daily habit on some days is valid');
delete from public.habits where id = 'f6000000-0000-0000-0000-0000000000ff';

select ok(public.habit_scheduled_on(null, current_date), 'no weekdays: every day is scheduled');
select ok(public.habit_scheduled_on(array[extract(isodow from current_date)::smallint], current_date), 'today''s weekday is scheduled');
select ok(not public.habit_scheduled_on(array[(extract(isodow from current_date)::int % 7 + 1)::smallint], current_date), 'another weekday is a rest day');

-- ============================================================ fixtures
insert into public.habits (id, user_id, name, icon, frequency_type, visibility, created_at, weekdays) values
  ('f6000000-0000-0000-0000-000000000001', 'f5000000-0000-0000-0000-000000000001', 'Leer', 'book', 'daily', 'friends', now() - interval '30 days', null),
  ('f6000000-0000-0000-0000-000000000002', 'f5000000-0000-0000-0000-000000000001', 'Correr', 'book', 'daily', 'friends', now() - interval '30 days', null),
  ('f6000000-0000-0000-0000-000000000003', 'f5000000-0000-0000-0000-000000000001', 'Yoga', 'book', 'daily', 'friends', now() - interval '30 days',
    (select array_agg(d::smallint) from generate_series(1, 7) d where d <> extract(isodow from current_date - 1)::int)),
  ('f6000000-0000-0000-0000-000000000004', 'f5000000-0000-0000-0000-000000000001', 'Nuevo', 'book', 'daily', 'private', now() - interval '30 days', null),
  ('f6000000-0000-0000-0000-000000000005', 'f5000000-0000-0000-0000-000000000002', 'Leer', 'book', 'daily', 'friends', now() - interval '30 days', null),
  ('f6000000-0000-0000-0000-000000000006', 'f5000000-0000-0000-0000-000000000002', 'Correr', 'book', 'daily', 'friends', now() - interval '30 days', null);
-- Leer: 8 days done up to the day before yesterday; Correr: 3 days; Yoga: every scheduled day up to
-- the day before yesterday (yesterday rests); Nuevo: nothing.
insert into public.checkins (habit_id, user_id, local_date)
select 'f6000000-0000-0000-0000-000000000001'::uuid, 'f5000000-0000-0000-0000-000000000001'::uuid, current_date - g from generate_series(2, 9) g
union all
select 'f6000000-0000-0000-0000-000000000002'::uuid, 'f5000000-0000-0000-0000-000000000001'::uuid, current_date - g from generate_series(2, 4) g
union all
select 'f6000000-0000-0000-0000-000000000003'::uuid, 'f5000000-0000-0000-0000-000000000001'::uuid, current_date - g from generate_series(2, 9) g
  where extract(isodow from current_date - g)::int <> extract(isodow from current_date - 1)::int
union all
select 'f6000000-0000-0000-0000-000000000005'::uuid, 'f5000000-0000-0000-0000-000000000002'::uuid, current_date - g from generate_series(2, 5) g
union all
select 'f6000000-0000-0000-0000-000000000006'::uuid, 'f5000000-0000-0000-0000-000000000002'::uuid, current_date - g from generate_series(2, 3) g;

-- user 03 is a friend of user 01 (sees its non-private habits); user 02 is a stranger to both
insert into public.friendships (requester_id, addressee_id, status) values
  ('f5000000-0000-0000-0000-000000000001', 'f5000000-0000-0000-0000-000000000003', 'accepted');

-- ============================================================ habit_schedules
select has_table('public', 'habit_schedules', 'habit_schedules exists');
select ok((select relrowsecurity from pg_class where oid = 'public.habit_schedules'::regclass), 'with RLS on');
select ok(has_table_privilege('authenticated', 'public.habit_schedules', 'SELECT'), 'clients read schedules');
select ok(not has_table_privilege('authenticated', 'public.habit_schedules', 'INSERT'), 'but never write them');
select is((select effective_from from public.habit_schedules where habit_id = 'f6000000-0000-0000-0000-000000000001'),
  current_date - 30, 'a new habit gets a schedule from its creation day');

-- the cheat: Leer missed yesterday; dropping yesterday's weekday TODAY must not turn that miss into a rest day
update public.habits
set weekdays = (select array_agg(d::smallint) from generate_series(1, 7) d where d <> extract(isodow from current_date - 1)::int)
where id = 'f6000000-0000-0000-0000-000000000001';
select is((select array_agg(effective_from order by effective_from) from public.habit_schedules where habit_id = 'f6000000-0000-0000-0000-000000000001'),
  array[current_date - 30, current_date], 'changing the days adds a schedule from today');
select ok(public.habit_due_on('f6000000-0000-0000-0000-000000000001', current_date - 1), 'yesterday is still judged by the old days');
select ok(not public.habit_due_on('f6000000-0000-0000-0000-000000000001', current_date + 6), 'next week uses the new days');
select ok(not public.habit_due_on('f6000000-0000-0000-0000-000000000003', current_date - 1), 'Yoga rested yesterday from the start');

-- ============================================================ streak_freezes table
select has_table('public', 'streak_freezes', 'streak_freezes exists');
select ok((select relrowsecurity from pg_class where oid = 'public.streak_freezes'::regclass), 'with RLS on');
select ok(has_table_privilege('authenticated', 'public.streak_freezes', 'SELECT'), 'clients read');
select ok(not has_table_privilege('authenticated', 'public.streak_freezes', 'INSERT'), 'but never insert');
select ok(not has_table_privilege('authenticated', 'public.streak_freezes', 'UPDATE'), 'update');
select ok(not has_table_privilege('authenticated', 'public.streak_freezes', 'DELETE'), 'or delete');
select ok(not has_table_privilege('anon', 'public.streak_freezes', 'SELECT'), 'anon reads nothing');

select ok(not has_function_privilege('authenticated', 'public.apply_streak_freezes(uuid)', 'EXECUTE'), 'clients cannot spend anyone''s freezes');
select ok(has_function_privilege('service_role', 'public.apply_streak_freezes_for(uuid[])', 'EXECUTE'), 'the cron can');
select ok(not has_function_privilege('authenticated', 'public.apply_streak_freezes_for(uuid[])', 'EXECUTE'), 'clients cannot run the batch');
select ok(has_function_privilege('authenticated', 'public.claim_streak_freezes()', 'EXECUTE'), 'clients claim their own');
select ok(not has_function_privilege('anon', 'public.claim_streak_freezes()', 'EXECUTE'), 'anon cannot');
select ok(not has_function_privilege('authenticated', 'public.has_plus(uuid)', 'EXECUTE'), 'has_plus is internal');

-- ============================================================ launch floor
select is(public.streak_freeze_floor(), '2026-12-10'::date, 'the launch floor');
create or replace function public.streak_freeze_floor() returns date language sql immutable set search_path = '' as $$ select current_date $$;
select is(public.apply_streak_freezes('f5000000-0000-0000-0000-000000000001'), 0, 'no freeze for a day before the floor');
-- (rolled back) the floor in the past for the rest of the scenario
create or replace function public.streak_freeze_floor() returns date language sql immutable set search_path = '' as $$ select date '2000-01-01' $$;

-- ============================================================ consumption
select is(public.apply_streak_freezes('f5000000-0000-0000-0000-000000000001'), 1, 'free: one freeze spent');
select is(
  (select array_agg(habit_id::text || '@' || (current_date - local_date)) from public.streak_freezes where user_id = 'f5000000-0000-0000-0000-000000000001'),
  array['f6000000-0000-0000-0000-000000000001@1'],
  'on yesterday, for the longest streak (Leer over Correr); Yoga rested, Nuevo had nothing to protect');
select is(public.apply_streak_freezes('f5000000-0000-0000-0000-000000000001'), 0, 'idempotent: a second run spends nothing');

select is(public.apply_streak_freezes_for(array['f5000000-0000-0000-0000-000000000002']::uuid[]), 2, 'plus: both habits protected');
select is((select count(*)::int from public.streak_freezes where user_id = 'f5000000-0000-0000-0000-000000000002'), 2, 'two rows for plus');
-- refund race: a freeze that slipped onto a day with a counted check-in is removed before counting
insert into public.streak_freezes (user_id, habit_id, local_date)
values ('f5000000-0000-0000-0000-000000000002', 'f6000000-0000-0000-0000-000000000005', current_date - 2);
select is(public.apply_streak_freezes('f5000000-0000-0000-0000-000000000002'), 0, 'nothing new to spend');
select is((select count(*)::int from public.streak_freezes where user_id = 'f5000000-0000-0000-0000-000000000002' and local_date = current_date - 2), 0,
  'the freeze on a checked-in day is given back');

-- a late check-in for the frozen day gives the freeze back, and the next run spends it on Correr
insert into public.checkins (habit_id, user_id, local_date)
values ('f6000000-0000-0000-0000-000000000001', 'f5000000-0000-0000-0000-000000000001', current_date - 1);
select is((select count(*)::int from public.streak_freezes where habit_id = 'f6000000-0000-0000-0000-000000000001'), 0, 'a check-in on a frozen day refunds it');
select is(public.apply_streak_freezes('f5000000-0000-0000-0000-000000000001'), 1, 'the refunded freeze goes to the next streak');
select is((select habit_id from public.streak_freezes where user_id = 'f5000000-0000-0000-0000-000000000001'),
  'f6000000-0000-0000-0000-000000000002'::uuid, 'Correr');

-- ============================================================ claim (client)
set local role authenticated;
set local request.jwt.claims = '{"sub":"f5000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((public.claim_streak_freezes() ->> 'allowance')::int, 1, 'free allowance is 1 a month');
select is((public.claim_streak_freezes() ->> 'used')::int,
  case when extract(day from current_date) = 1 then 0 else 1 end, 'used this month');
select is((select count(*)::int from public.streak_freezes), 1, 'RLS: only my own freezes');
select is(jsonb_array_length(public.claim_streak_freezes() -> 'schedules'), 5, 'the claim carries my schedules (Leer has two)');
select is((select frozen from public.habit_streak_extras(array['f6000000-0000-0000-0000-000000000002']::uuid[])),
  array[current_date - 1], 'extras: my own frozen days');
reset role;

-- a friend sees the same frozen days and schedules of non-private habits, nothing of private ones
set local role authenticated;
set local request.jwt.claims = '{"sub":"f5000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select array_agg(habit_id order by habit_id) from public.habit_streak_extras(array[
    'f6000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000002',
    'f6000000-0000-0000-0000-000000000004', 'f6000000-0000-0000-0000-000000000005']::uuid[])),
  array['f6000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000002']::uuid[],
  'friend: non-private habits only; never a stranger''s');
select is((select frozen from public.habit_streak_extras(array['f6000000-0000-0000-0000-000000000002']::uuid[])),
  array[current_date - 1], 'friend: the same frozen days as the owner');
select is((select count(*)::int from public.habit_schedules where user_id = 'f5000000-0000-0000-0000-000000000001'), 4,
  'friend reads schedules like habits (Leer two, Correr, Yoga; not the private one)');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"f5000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*)::int from public.habit_schedules where user_id = 'f5000000-0000-0000-0000-000000000001'), 0, 'a stranger reads none');
reset role;
select ok(not has_function_privilege('anon', 'public.habit_streak_extras(uuid[])', 'EXECUTE'), 'anon cannot read extras');

-- ============================================================ reminders skip rest days
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
values ('f5000000-0000-0000-0000-000000000003', 'https://fcm.googleapis.com/fcm/send/sf', 'k', 'a');
insert into public.habits (id, user_id, name, icon, frequency_type, visibility, reminder_time, weekdays) values
  ('f6000000-0000-0000-0000-000000000007', 'f5000000-0000-0000-0000-000000000003', 'Libre', 'book', 'daily', 'friends', '07:00',
    array[(extract(isodow from current_date)::int % 7 + 1)::smallint]),
  ('f6000000-0000-0000-0000-000000000008', 'f5000000-0000-0000-0000-000000000003', 'Hoy', 'book', 'daily', 'friends', '07:00',
    array[extract(isodow from current_date)::smallint]);
select is((select array_agg(habit_id) from public.habit_reminder_candidates() where user_id = 'f5000000-0000-0000-0000-000000000003'),
  array['f6000000-0000-0000-0000-000000000008']::uuid[], 'no habit reminder on a rest day');
select is((select name from public.nudge_pending_habit('f5000000-0000-0000-0000-000000000003', current_date)), 'Hoy', 'nudges skip a resting habit');
update public.habits set visibility = 'public' where id = 'f6000000-0000-0000-0000-000000000008';
select is((public.public_profile('sf_rem') -> 'habits' -> 0 -> 'weekdays')::text,
  jsonb_build_array(extract(isodow from current_date)::int)::text, 'the public profile carries the habit days');
select is(jsonb_array_length(public.public_profile('sf_rem') -> 'habits' -> 0 -> 'schedules'), 1, 'and its schedules');
select is(public.public_profile('sf_rem') -> 'habits' -> 0 -> 'frozen', '[]'::jsonb, 'and its frozen days');

select * from finish();
rollback;
