begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('ce000000-0000-0000-0000-00000000000a', 'delchk-a@example.com'),
  ('ce000000-0000-0000-0000-00000000000b', 'delchk-b@example.com');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('ce000000-0000-0000-0000-00000000000a', 'delc_a', 'Ana', 'Uno', '1990-01-01', now(), 'UTC'),
  ('ce000000-0000-0000-0000-00000000000b', 'delc_b', 'Beto', 'Dos', '1990-01-01', now(), 'UTC');

insert into public.habits (id, user_id, name, icon, frequency_type, visibility, log_type, requires_photo) values
  ('cd000000-0000-0000-0000-000000000001', 'ce000000-0000-0000-0000-00000000000a', 'Leer', 'book', 'daily', 'friends', 'none', false),
  ('cd000000-0000-0000-0000-000000000002', 'ce000000-0000-0000-0000-00000000000a', 'Gimnasio', 'barbell', 'daily', 'friends', 'workout', true);
insert into public.habits (id, user_id, name, icon, frequency_type, visibility, log_type, quantity_unit, quantity_target, quantity_step) values
  ('cd000000-0000-0000-0000-000000000003', 'ce000000-0000-0000-0000-00000000000a', 'Agua', 'drop', 'daily', 'friends', 'quantity', 'ml', 2000, 250);

insert into public.habit_items (id, habit_id, user_id, label, position, requires_photo) values
  ('cf000000-0000-0000-0000-000000000001', 'cd000000-0000-0000-0000-000000000001', 'ce000000-0000-0000-0000-00000000000a', 'Capítulo', 0, true);

insert into public.checkins (id, habit_id, user_id, local_date, photo_path) values
  ('cc000000-0000-0000-0000-000000000001', 'cd000000-0000-0000-0000-000000000001', 'ce000000-0000-0000-0000-00000000000a', current_date,
   'ce000000-0000-0000-0000-00000000000a/cc000000-0000-0000-0000-000000000001.jpg'),
  ('cc000000-0000-0000-0000-000000000002', 'cd000000-0000-0000-0000-000000000001', 'ce000000-0000-0000-0000-00000000000a', current_date - 1, null),
  ('cc000000-0000-0000-0000-000000000003', 'cd000000-0000-0000-0000-000000000002', 'ce000000-0000-0000-0000-00000000000a', current_date,
   'ce000000-0000-0000-0000-00000000000a/cc000000-0000-0000-0000-000000000003.jpg'),
  ('cc000000-0000-0000-0000-000000000004', 'cd000000-0000-0000-0000-000000000003', 'ce000000-0000-0000-0000-00000000000a', current_date, null);

insert into public.checkin_items (id, item_id, habit_id, user_id, local_date, photo_path) values
  ('cb000000-0000-0000-0000-000000000001', 'cf000000-0000-0000-0000-000000000001', 'cd000000-0000-0000-0000-000000000001',
   'ce000000-0000-0000-0000-00000000000a', current_date, 'ce000000-0000-0000-0000-00000000000a/items/cb000000-0000-0000-0000-000000000001.jpg'),
  ('cb000000-0000-0000-0000-000000000002', 'cf000000-0000-0000-0000-000000000001', 'cd000000-0000-0000-0000-000000000001',
   'ce000000-0000-0000-0000-00000000000a', current_date - 1, null);

insert into public.exercises (id, user_id, name, muscle_group) values
  ('ca000000-0000-0000-0000-000000000001', 'ce000000-0000-0000-0000-00000000000a', 'Press', 'chest');
insert into public.workout_sessions (id, user_id, habit_id, checkin_id, local_date, day_types) values
  ('c9000000-0000-0000-0000-000000000001', 'ce000000-0000-0000-0000-00000000000a', 'cd000000-0000-0000-0000-000000000002',
   'cc000000-0000-0000-0000-000000000003', current_date, array['chest']);
insert into public.workout_sets (session_id, user_id, local_date, exercise_id, position, reps, weight_kg) values
  ('c9000000-0000-0000-0000-000000000001', 'ce000000-0000-0000-0000-00000000000a', current_date, 'ca000000-0000-0000-0000-000000000001', 1, 10, 50);

insert into public.quantity_entries (id, user_id, habit_id, local_date, amount) values
  ('c8000000-0000-0000-0000-000000000001', 'ce000000-0000-0000-0000-00000000000a', 'cd000000-0000-0000-0000-000000000003', current_date, 2000);

select ok(not has_function_privilege('anon', 'public.admin_delete_checkin(uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.admin_delete_checkin(uuid)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.admin_delete_checkin(uuid)', 'EXECUTE'),
  'admin_delete_checkin is service_role only');
select lives_ok($$ insert into public.admin_actions (admin_id, target_user_id, action, detail)
  values ('ce000000-0000-0000-0000-00000000000b', 'ce000000-0000-0000-0000-00000000000a', 'delete_checkin', 'Gimnasio') $$,
  'admin_actions accepts delete_checkin');
select throws_ok($$ insert into public.admin_actions (admin_id, target_user_id, action) values ('ce000000-0000-0000-0000-00000000000b', 'ce000000-0000-0000-0000-00000000000a', 'nuke') $$,
  '23514', null, 'admin_actions still rejects unknown actions');

set local role anon;
select throws_ok($$ select * from public.admin_delete_checkin('cc000000-0000-0000-0000-000000000001') $$, '42501', null, 'anon is denied');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"ce000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ select * from public.admin_delete_checkin('cc000000-0000-0000-0000-000000000001') $$, '42501', null, 'authenticated cannot call admin_delete_checkin');
reset role;
select is((select count(*)::int from public.checkins where id = 'cc000000-0000-0000-0000-000000000001'), 1, 'check-in survives a client call');

set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select results_eq(
  $$ select user_id, habit_name, local_date, photo_paths from public.admin_delete_checkin('cc000000-0000-0000-0000-000000000001') $$,
  $$ values (
    'ce000000-0000-0000-0000-00000000000a'::uuid,
    'Leer'::text,
    current_date,
    array[
      'ce000000-0000-0000-0000-00000000000a/cc000000-0000-0000-0000-000000000001.jpg',
      'ce000000-0000-0000-0000-00000000000a/items/cb000000-0000-0000-0000-000000000001.jpg'
    ]
  ) $$,
  'admin delete returns owner, habit, day and photo paths');
select throws_ok($$ select * from public.admin_delete_checkin('cc000000-0000-0000-0000-0000000000ff') $$, 'P0001', 'checkin_not_found', 'missing check-in is checkin_not_found');
select lives_ok($$ select * from public.admin_delete_checkin('cc000000-0000-0000-0000-000000000003') $$, 'admin can delete a gym photo check-in');
select lives_ok($$ select * from public.admin_delete_checkin('cc000000-0000-0000-0000-000000000004') $$, 'admin can delete a quantity check-in');
reset role;

select is((select count(*)::int from public.checkins where id = 'cc000000-0000-0000-0000-000000000001'), 0, 'photo check-in gone');
select is((select count(*)::int from public.checkin_items where id = 'cb000000-0000-0000-0000-000000000001'), 0, 'same-day step gone');
select is((select count(*)::int from public.checkins where id = 'cc000000-0000-0000-0000-000000000002'), 1, 'other day check-in stays');
select is((select count(*)::int from public.checkin_items where id = 'cb000000-0000-0000-0000-000000000002'), 1, 'other day step stays');
select is((select count(*)::int from public.habits where id = 'cd000000-0000-0000-0000-000000000001'), 1, 'habit stays');
select is((select count(*)::int from public.checkins where habit_id = 'cd000000-0000-0000-0000-000000000001' and local_date = current_date), 0, 'today is pending again');
select is((select count(*)::int from public.workout_sessions where id = 'c9000000-0000-0000-0000-000000000001'), 0, 'workout session gone');
select is((select count(*)::int from public.workout_sets where session_id = 'c9000000-0000-0000-0000-000000000001'), 0, 'workout sets gone');
select is((select count(*)::int from public.quantity_entries where id = 'c8000000-0000-0000-0000-000000000001'), 0, 'quantity entries of that day gone');
select is((select count(*)::int from public.checkins where id = 'cc000000-0000-0000-0000-000000000004'), 0, 'quantity check-in gone');

select * from finish();
rollback;
