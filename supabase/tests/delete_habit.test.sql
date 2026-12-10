begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

-- A owns the habits, B is another user, C is A's rival / group mate.
insert into auth.users (id, email) values
  ('de000000-0000-0000-0000-00000000000a', 'delhabit-a@example.com'),
  ('de000000-0000-0000-0000-00000000000b', 'delhabit-b@example.com'),
  ('de000000-0000-0000-0000-00000000000c', 'delhabit-c@example.com');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('de000000-0000-0000-0000-00000000000a', 'delh_a', 'Ana', 'Uno', '1990-01-01', now(), 'UTC'),
  ('de000000-0000-0000-0000-00000000000b', 'delh_b', 'Beto', 'Dos', '1990-01-01', now(), 'UTC'),
  ('de000000-0000-0000-0000-00000000000c', 'delh_c', 'Caro', 'Tres', '1990-01-01', now(), 'UTC');

insert into public.habits (id, user_id, name, icon, frequency_type, visibility, log_type) values
  -- 1: steps + photos + goal (plain habit)
  ('dd000000-0000-0000-0000-000000000001', 'de000000-0000-0000-0000-00000000000a', 'Leer', 'book', 'daily', 'friends', 'none'),
  -- 2: workout log
  ('dd000000-0000-0000-0000-000000000002', 'de000000-0000-0000-0000-00000000000a', 'Gimnasio', 'barbell', 'daily', 'friends', 'workout'),
  -- 3: admin deletes it
  ('dd000000-0000-0000-0000-000000000003', 'de000000-0000-0000-0000-00000000000a', 'Meditar', 'leaf', 'daily', 'friends', 'none'),
  -- 4: in a finished challenge with C
  ('dd000000-0000-0000-0000-000000000004', 'de000000-0000-0000-0000-00000000000a', 'Correr', 'run', 'daily', 'friends', 'none'),
  -- 5: in a live group membership
  ('dd000000-0000-0000-0000-000000000005', 'de000000-0000-0000-0000-00000000000a', 'Grupo vivo', 'barbell', 'daily', 'friends', 'none'),
  -- 6: in a group A already left
  ('dd000000-0000-0000-0000-000000000006', 'de000000-0000-0000-0000-00000000000a', 'Grupo dejado', 'barbell', 'daily', 'friends', 'none'),
  -- C's habits
  ('dd000000-0000-0000-0000-00000000000c', 'de000000-0000-0000-0000-00000000000c', 'Correr C', 'run', 'daily', 'friends', 'none'),
  -- 7: in an active challenge (item) with C
  ('dd000000-0000-0000-0000-000000000007', 'de000000-0000-0000-0000-00000000000a', 'Reto activo', 'run', 'daily', 'friends', 'none');

insert into public.habit_items (id, habit_id, user_id, label, position, requires_photo) values
  ('df000000-0000-0000-0000-000000000001', 'dd000000-0000-0000-0000-000000000001', 'de000000-0000-0000-0000-00000000000a', 'Capítulo', 0, false);
insert into public.checkins (id, habit_id, user_id, local_date, photo_path) values
  ('dc000000-0000-0000-0000-000000000001', 'dd000000-0000-0000-0000-000000000001', 'de000000-0000-0000-0000-00000000000a', current_date,
   'de000000-0000-0000-0000-00000000000a/dc000000-0000-0000-0000-000000000001.jpg'),
  ('dc000000-0000-0000-0000-000000000002', 'dd000000-0000-0000-0000-000000000001', 'de000000-0000-0000-0000-00000000000a', current_date - 1, null),
  ('dc000000-0000-0000-0000-000000000003', 'dd000000-0000-0000-0000-000000000002', 'de000000-0000-0000-0000-00000000000a', current_date, null),
  ('dc000000-0000-0000-0000-000000000004', 'dd000000-0000-0000-0000-000000000003', 'de000000-0000-0000-0000-00000000000a', current_date,
   'de000000-0000-0000-0000-00000000000a/dc000000-0000-0000-0000-000000000004.jpg'),
  ('dc000000-0000-0000-0000-000000000006', 'dd000000-0000-0000-0000-000000000006', 'de000000-0000-0000-0000-00000000000a', current_date, null);
insert into public.checkin_items (id, item_id, habit_id, user_id, local_date, photo_path) values
  ('db000000-0000-0000-0000-000000000001', 'df000000-0000-0000-0000-000000000001', 'dd000000-0000-0000-0000-000000000001',
   'de000000-0000-0000-0000-00000000000a', current_date, 'de000000-0000-0000-0000-00000000000a/items/db000000-0000-0000-0000-000000000001.jpg');
insert into public.goals (user_id, habit_id, kind, target) values
  ('de000000-0000-0000-0000-00000000000a', 'dd000000-0000-0000-0000-000000000001', 'total', 10);
insert into public.exercises (id, user_id, name, muscle_group) values
  ('da000000-0000-0000-0000-000000000001', 'de000000-0000-0000-0000-00000000000a', 'Press', 'chest');
insert into public.workout_sessions (id, user_id, habit_id, checkin_id, local_date, day_types) values
  ('d9000000-0000-0000-0000-000000000001', 'de000000-0000-0000-0000-00000000000a', 'dd000000-0000-0000-0000-000000000002',
   'dc000000-0000-0000-0000-000000000003', current_date, array['chest']);
insert into public.workout_sets (session_id, user_id, local_date, exercise_id, position, reps, weight_kg) values
  ('d9000000-0000-0000-0000-000000000001', 'de000000-0000-0000-0000-00000000000a', current_date, 'da000000-0000-0000-0000-000000000001', 1, 10, 50);

insert into public.challenges (id, creator_id, rival_id, creator_habit_id, rival_habit_id, frequency_type, requires_photo, weeks, fine_amount, timezone, status)
values ('d8000000-0000-0000-0000-000000000001', 'de000000-0000-0000-0000-00000000000a', 'de000000-0000-0000-0000-00000000000c',
  'dd000000-0000-0000-0000-000000000004', 'dd000000-0000-0000-0000-00000000000c', 'daily', false, 1, 0, 'UTC', 'finished');
insert into public.challenges (id, creator_id, rival_id, creator_habit_id, rival_habit_id, frequency_type, requires_photo, weeks, fine_amount, timezone, status)
values ('d8000000-0000-0000-0000-000000000002', 'de000000-0000-0000-0000-00000000000c', 'de000000-0000-0000-0000-00000000000a',
  'dd000000-0000-0000-0000-00000000000c', null, 'daily', false, 1, 0, 'UTC', 'proposed');
-- the challenge's first sub-reto is created for it; only the item points at habit 7
update public.challenge_items set rival_habit_id = 'dd000000-0000-0000-0000-000000000007'
where challenge_id = 'd8000000-0000-0000-0000-000000000002';

insert into public.groups (id, name, icon, color, commitment_name, commitment_icon, target_per_week, requires_photo, timezone, created_by) values
  ('d7000000-0000-0000-0000-000000000001', 'Vivo', 'barbell', 'salvia', 'Gym', 'barbell', 3, false, 'UTC', 'de000000-0000-0000-0000-00000000000c');
insert into public.group_members (group_id, user_id, role, habit_id, joined_on, counts_from) values
  ('d7000000-0000-0000-0000-000000000001', 'de000000-0000-0000-0000-00000000000c', 'admin', null, current_date, current_date),
  ('d7000000-0000-0000-0000-000000000001', 'de000000-0000-0000-0000-00000000000a', 'member', 'dd000000-0000-0000-0000-000000000005', current_date, current_date);
insert into public.groups (id, name, icon, color, commitment_name, commitment_icon, target_per_week, requires_photo, timezone, created_by) values
  ('d7000000-0000-0000-0000-000000000002', 'Dejado', 'barbell', 'salvia', 'Gym', 'barbell', 3, false, 'UTC', 'de000000-0000-0000-0000-00000000000c');
insert into public.group_members (id, group_id, user_id, role, habit_id, joined_on, counts_from, left_at, left_reason, is_live) values
  ('d6000000-0000-0000-0000-000000000001', 'd7000000-0000-0000-0000-000000000002', 'de000000-0000-0000-0000-00000000000a', 'member',
   'dd000000-0000-0000-0000-000000000006', current_date - 10, current_date - 10, now(), 'left', false);

-- privileges
select ok(has_function_privilege('authenticated', 'public.delete_habit(uuid)', 'EXECUTE'), 'authenticated can call delete_habit');
select ok(not has_function_privilege('anon', 'public.delete_habit(uuid)', 'EXECUTE'), 'anon cannot call delete_habit');
select ok(not has_function_privilege('anon', 'public.admin_delete_habit(uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.admin_delete_habit(uuid)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.admin_delete_habit(uuid)', 'EXECUTE'), 'admin_delete_habit is service_role only');
select ok(not has_function_privilege('anon', 'public.delete_habit_core(uuid, uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.delete_habit_core(uuid, uuid)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.delete_habit_core(uuid, uuid)', 'EXECUTE'), 'delete_habit_core is internal');
select lives_ok($$ insert into public.admin_actions (admin_id, target_user_id, action, detail)
  values ('de000000-0000-0000-0000-00000000000c', 'de000000-0000-0000-0000-00000000000a', 'delete_habit', 'Leer') $$, 'admin_actions accepts delete_habit');
select throws_ok($$ insert into public.admin_actions (admin_id, target_user_id, action) values ('de000000-0000-0000-0000-00000000000c', 'de000000-0000-0000-0000-00000000000a', 'nuke') $$,
  '23514', null, 'admin_actions still rejects unknown actions');

-- anon
set local role anon;
select throws_ok($$ select public.delete_habit('dd000000-0000-0000-0000-000000000001') $$, '42501', null, 'anon is denied');
reset role;

-- another user cannot delete A's habit
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"de000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$ select public.delete_habit('dd000000-0000-0000-0000-000000000001') $$, 'P0001', 'habit_not_found', 'another user gets habit_not_found');
select throws_ok($$ select * from public.admin_delete_habit('dd000000-0000-0000-0000-000000000001') $$, '42501', null, 'authenticated cannot call admin_delete_habit');
select throws_ok($$ select public.delete_habit('dd000000-0000-0000-0000-0000000000ff') $$, 'P0001', 'habit_not_found', 'missing habit is habit_not_found');
reset role;
select is((select count(*)::int from public.habits where id = 'dd000000-0000-0000-0000-000000000001'), 1, 'habit survives a foreign delete');

-- owner
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"de000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
create temp table out1 as select public.delete_habit('dd000000-0000-0000-0000-000000000001') as paths;
select is((select array(select unnest(paths) order by 1) from out1),
  array['de000000-0000-0000-0000-00000000000a/dc000000-0000-0000-0000-000000000001.jpg',
        'de000000-0000-0000-0000-00000000000a/items/db000000-0000-0000-0000-000000000001.jpg'],
  'owner delete returns check-in and step photo paths');
select is((select paths from (select public.delete_habit('dd000000-0000-0000-0000-000000000002') as paths) s), '{}'::text[], 'no photos -> empty array');
select throws_ok($$ select public.delete_habit('dd000000-0000-0000-0000-000000000004') $$, 'P0001', 'habit_in_use', 'habit in a challenge is in use');
select throws_ok($$ select public.delete_habit('dd000000-0000-0000-0000-000000000007') $$, 'P0001', 'habit_in_use', 'habit in a proposed sub-reto is in use');
select throws_ok($$ select public.delete_habit('dd000000-0000-0000-0000-000000000005') $$, 'P0001', 'habit_in_use', 'habit in a live group is in use');
select lives_ok($$ select public.delete_habit('dd000000-0000-0000-0000-000000000006') $$, 'habit of a group already left deletes');
reset role;

select is((select count(*)::int from public.habits where id in ('dd000000-0000-0000-0000-000000000001', 'dd000000-0000-0000-0000-000000000002', 'dd000000-0000-0000-0000-000000000006')), 0, 'habits gone');
select is((select count(*)::int from public.checkins where habit_id in ('dd000000-0000-0000-0000-000000000001', 'dd000000-0000-0000-0000-000000000002', 'dd000000-0000-0000-0000-000000000006')), 0, 'check-ins gone');
select is((select count(*)::int from public.habit_items where habit_id = 'dd000000-0000-0000-0000-000000000001'), 0, 'steps gone');
select is((select count(*)::int from public.checkin_items where habit_id = 'dd000000-0000-0000-0000-000000000001'), 0, 'step check-ins gone');
select is((select count(*)::int from public.goals where habit_id = 'dd000000-0000-0000-0000-000000000001'), 0, 'goals gone');
select is((select count(*)::int from public.workout_sessions where id = 'd9000000-0000-0000-0000-000000000001'), 0, 'workout session gone');
select is((select count(*)::int from public.workout_sets where session_id = 'd9000000-0000-0000-0000-000000000001'), 0, 'workout sets gone');
select is((select count(*)::int from public.exercises where id = 'da000000-0000-0000-0000-000000000001'), 1, 'own exercise catalog is kept');
select ok((select habit_id is null from public.group_members where id = 'd6000000-0000-0000-0000-000000000001'), 'left membership keeps its row, unlinked');
select is((select count(*)::int from public.habits where id in ('dd000000-0000-0000-0000-000000000004', 'dd000000-0000-0000-0000-000000000005', 'dd000000-0000-0000-0000-000000000007')), 3, 'in-use habits survive');
select is((select count(*)::int from public.challenges where id in ('d8000000-0000-0000-0000-000000000001', 'd8000000-0000-0000-0000-000000000002')), 2, 'challenges untouched');

-- deleted account cannot delete
update public.profiles set deleted_at = now() where id = 'de000000-0000-0000-0000-00000000000b';
insert into public.habits (id, user_id, name, icon, frequency_type, visibility, log_type) values
  ('dd000000-0000-0000-0000-00000000000b', 'de000000-0000-0000-0000-00000000000b', 'Gone', 'book', 'daily', 'friends', 'none');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"de000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok($$ select public.delete_habit('dd000000-0000-0000-0000-00000000000b') $$, '28000', 'not_authenticated', 'deleted account is refused');
reset role;

-- admin
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select results_eq($$ select user_id, name, photo_paths from public.admin_delete_habit('dd000000-0000-0000-0000-000000000003') $$,
  $$ values ('de000000-0000-0000-0000-00000000000a'::uuid, 'Meditar'::text, array['de000000-0000-0000-0000-00000000000a/dc000000-0000-0000-0000-000000000004.jpg']) $$,
  'admin delete returns owner, name and photo paths');
select throws_ok($$ select * from public.admin_delete_habit('dd000000-0000-0000-0000-000000000004') $$, 'P0001', 'habit_in_use', 'admin delete respects habit_in_use');
select throws_ok($$ select * from public.admin_delete_habit('dd000000-0000-0000-0000-0000000000ff') $$, 'P0001', 'habit_not_found', 'admin delete of missing habit');
reset role;
select is((select count(*)::int from public.checkins where habit_id = 'dd000000-0000-0000-0000-000000000003'), 0, 'admin delete removed check-ins');

select * from finish();
rollback;
