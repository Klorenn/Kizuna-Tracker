begin;
-- supabase/seed.sql loads local test users; these tests build their own fixtures inside
-- this transaction, so clear the seed first (rolled back at the end).
truncate public.profiles cascade;
delete from auth.users where email like '%@example.com';
create extension if not exists pgtap with schema extensions;
select plan(27);

-- Fixtures:
--   a (America/Santiago): Nuevo (no history), Viejo (one check-in), Guardado (archived by the owner)
--   b (America/Santiago): Ajeno
insert into auth.users (id) values
  ('5a000000-0000-0000-0000-00000000000a'), ('5a000000-0000-0000-0000-00000000000b');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('5a000000-0000-0000-0000-00000000000a', 'sd_a', 'S', 'A', '1990-01-01', now(), 'America/Santiago'),
  ('5a000000-0000-0000-0000-00000000000b', 'sd_b', 'S', 'B', '1990-01-01', now(), 'America/Santiago');
insert into public.habits (id, user_id, name, icon, frequency_type, requires_photo, visibility) values
  ('5b000000-0000-0000-0000-000000000001', '5a000000-0000-0000-0000-00000000000a', 'Nuevo', 'book', 'daily', false, 'friends'),
  ('5b000000-0000-0000-0000-000000000002', '5a000000-0000-0000-0000-00000000000a', 'Viejo', 'book', 'daily', false, 'friends'),
  ('5b000000-0000-0000-0000-000000000003', '5a000000-0000-0000-0000-00000000000a', 'Guardado', 'book', 'daily', false, 'friends'),
  ('5b000000-0000-0000-0000-000000000004', '5a000000-0000-0000-0000-00000000000b', 'Ajeno', 'book', 'daily', false, 'friends');
insert into public.checkins (habit_id, user_id, local_date) values
  ('5b000000-0000-0000-0000-000000000002', '5a000000-0000-0000-0000-00000000000a', (now() at time zone 'America/Santiago')::date);
update public.habits set archived_at = now() where id = '5b000000-0000-0000-0000-000000000003';

-- ============================================================ column and privileges
select has_column('public', 'habits', 'starts_on', 'habits.starts_on exists');
select col_type_is('public', 'habits', 'starts_on', 'date', 'it is a local date');
select ok(not has_column_privilege('authenticated', 'public.habits', 'starts_on', 'INSERT'), 'clients cannot insert it');
select ok(not has_column_privilege('authenticated', 'public.habits', 'starts_on', 'UPDATE'), 'nor update it');
select throws_ok($$ update public.habits set starts_on = current_date + 3 where id = '5b000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'a scheduled habit is always archived');
select ok(not has_function_privilege('anon', 'public.schedule_habit(uuid, date)', 'EXECUTE'), 'anon cannot schedule');
select ok(has_function_privilege('authenticated', 'public.schedule_habit(uuid, date)', 'EXECUTE'), 'the owner can');
select ok(not has_function_privilege('anon', 'public.activate_due_habits()', 'EXECUTE'), 'anon cannot activate');
select ok(has_function_privilege('service_role', 'public.activate_due_habits()', 'EXECUTE'), 'the cron can');

-- ============================================================ schedule_habit
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"5a000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select throws_ok($$ select public.schedule_habit('5b000000-0000-0000-0000-000000000004', current_date + 3) $$,
  'P0001', 'habit_not_found', 'not someone else''s habit');
select throws_ok($$ select public.schedule_habit('5b000000-0000-0000-0000-000000000001', (now() at time zone 'America/Santiago')::date) $$,
  'P0001', 'invalid_start_date', 'today is not a future start');
select throws_ok($$ select public.schedule_habit('5b000000-0000-0000-0000-000000000001', (now() at time zone 'America/Santiago')::date - 1) $$,
  'P0001', 'invalid_start_date', 'nor is the past');
select throws_ok($$ select public.schedule_habit('5b000000-0000-0000-0000-000000000001', (now() at time zone 'America/Santiago')::date + 366) $$,
  'P0001', 'invalid_start_date', 'at most a year ahead');
select throws_ok($$ select public.schedule_habit('5b000000-0000-0000-0000-000000000002', current_date + 3) $$,
  'P0001', 'habit_already_started', 'a habit with check-ins is never hidden');
select throws_ok($$ select public.schedule_habit('5b000000-0000-0000-0000-000000000003', current_date + 3) $$,
  'P0001', 'habit_already_started', 'nor one the owner archived');
select lives_ok($$ select public.schedule_habit('5b000000-0000-0000-0000-000000000002', null) $$,
  'no date on a live habit is a no-op');

select lives_ok($$ select public.schedule_habit('5b000000-0000-0000-0000-000000000001', (now() at time zone 'America/Santiago')::date + 3) $$,
  'a new habit can wait');
select ok((select archived_at is not null and starts_on = (now() at time zone 'America/Santiago')::date + 3
  from public.habits where id = '5b000000-0000-0000-0000-000000000001'), 'it is stored archived with its start day');
select lives_ok($$ select public.schedule_habit('5b000000-0000-0000-0000-000000000001', (now() at time zone 'America/Santiago')::date + 10) $$,
  'and can be moved');
select is((select public.activate_due_habits()), 0, 'not due yet: nothing starts');
select lives_ok($$ select public.schedule_habit('5b000000-0000-0000-0000-000000000001', null) $$, 'clearing the date');
select ok((select archived_at is null and starts_on is null from public.habits where id = '5b000000-0000-0000-0000-000000000001'),
  'starts it now');

-- ============================================================ activate_due_habits
select public.schedule_habit('5b000000-0000-0000-0000-000000000001', (now() at time zone 'America/Santiago')::date + 2);
reset role;
select set_config('request.jwt.claims', '', true);
-- the day arrives: b's habit is due too
update public.habits set starts_on = (now() at time zone 'America/Santiago')::date where id = '5b000000-0000-0000-0000-000000000001';
update public.habits set archived_at = now(), starts_on = (now() at time zone 'America/Santiago')::date - 1
  where id = '5b000000-0000-0000-0000-000000000004';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"5a000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select public.activate_due_habits()), 1, 'a signed-in caller starts only their own');
reset role;
select set_config('request.jwt.claims', '', true);
select ok((select archived_at is null and starts_on is null
    and (created_at at time zone 'America/Santiago')::date = (now() at time zone 'America/Santiago')::date
  from public.habits where id = '5b000000-0000-0000-0000-000000000001'),
  'started: live, and it counts from the start day');
select ok((select starts_on is not null from public.habits where id = '5b000000-0000-0000-0000-000000000004'),
  'the other user''s habit still waits');
select is((select public.activate_due_habits()), 1, 'the cron (no user) starts everyone''s');
select ok((select archived_at is null and (created_at at time zone 'America/Santiago')::date = (now() at time zone 'America/Santiago')::date - 1
  from public.habits where id = '5b000000-0000-0000-0000-000000000004'),
  'a late activation still counts from the chosen day');

select * from finish();
rollback;
