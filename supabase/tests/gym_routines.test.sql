begin;
-- Gym routines: workout_routines, workout_routine_exercises, save_routine, delete_routine
-- and save_workout(p_routine_id).
create extension if not exists pgtap with schema extensions;
select plan(49);

create schema tests;
create function tests.ex(k text) returns uuid language sql stable as $f$
  select id from public.exercises where key = k
$f$;
create function tests.sets(ex uuid, reps int, kg numeric, n int) returns jsonb language sql stable as $f$
  select coalesce(jsonb_agg(jsonb_build_object('exercise_id', ex, 'reps', reps, 'kg', kg)), '[]'::jsonb)
  from generate_series(1, n)
$f$;
-- n distinct catalog exercise ids
create function tests.catalog(n int) returns uuid[] language sql stable as $f$
  select array_agg(id) from (select id from public.exercises where user_id is null order by key limit n) c
$f$;
grant usage on schema tests to authenticated, anon;
grant execute on function tests.ex(text), tests.sets(uuid, int, numeric, int), tests.catalog(int) to authenticated, anon;

insert into auth.users (id) values
  ('a2000000-0000-0000-0000-000000000001'),
  ('a2000000-0000-0000-0000-000000000002');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('a2000000-0000-0000-0000-000000000001', 'rout_a', 'A', 'Test', '1990-01-01', now(), 'America/Santiago'),
  ('a2000000-0000-0000-0000-000000000002', 'rout_b', 'B', 'Test', '1990-01-01', now(), 'America/Santiago');
insert into public.habits (id, user_id, name, icon, frequency_type, visibility, log_type) values
  ('b2000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'Gimnasio', 'barbell', 'daily', 'friends', 'workout');
insert into public.checkins (id, habit_id, user_id, local_date) values
  ('c2000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', '2026-12-01');
insert into public.exercises (id, user_id, name, muscle_group) values
  ('e2000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'Propio A', 'arms'),
  ('e2000000-0000-0000-0000-000000000002', 'a2000000-0000-0000-0000-000000000002', 'Propio B', 'arms');
insert into public.exercises (id, user_id, name, muscle_group, archived_at) values
  ('e2000000-0000-0000-0000-000000000003', 'a2000000-0000-0000-0000-000000000001', 'Archivado A', 'arms', now());

-- ============================================================ schema (as postgres)
select ok((select bool_and(relrowsecurity) from pg_class
           where oid = any(array['public.workout_routines'::regclass, 'public.workout_routine_exercises'::regclass])),
  'RLS is enabled on both routine tables');
select ok((select bool_and(has_table_privilege('authenticated', 'public.' || t, 'SELECT'))
           from unnest(array['workout_routines', 'workout_routine_exercises']) t),
  'authenticated can select both routine tables');
select ok((select bool_and(not has_table_privilege('authenticated', 'public.' || t, p))
           from unnest(array['workout_routines', 'workout_routine_exercises']) t,
                unnest(array['INSERT', 'UPDATE', 'DELETE']) p),
  'authenticated cannot write either routine table directly');
select ok((select bool_and(not has_table_privilege('anon', 'public.' || t, 'SELECT'))
           from unnest(array['workout_routines', 'workout_routine_exercises']) t),
  'anon has no privileges on the routine tables');
select ok(not has_function_privilege('anon', 'public.save_routine(uuid,text,uuid[])', 'EXECUTE'), 'anon cannot execute save_routine');
select ok(not has_function_privilege('anon', 'public.delete_routine(uuid)', 'EXECUTE'), 'anon cannot execute delete_routine');
select ok(not has_function_privilege('anon', 'public.save_workout(uuid,text[],jsonb,text,double precision,double precision,uuid)', 'EXECUTE'),
  'anon cannot execute the 7-arg save_workout');
select ok(has_function_privilege('authenticated', 'public.save_workout(uuid,text[],jsonb,text,double precision,double precision,uuid)', 'EXECUTE'),
  'authenticated can execute the 7-arg save_workout');
select is((select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace and proname = 'save_workout'), 1,
  'save_workout has a single overload');

-- ============================================================ user 1
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a2000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

create temp table r1 as select public.save_routine(null, '  Pierna A  ', array[tests.ex('squat'), tests.ex('deadlift')]) as id;
grant all on r1 to authenticated;
select ok((select id from r1) is not null, 'save_routine creates a routine and returns its id');
select is((select name from public.workout_routines where id = (select id from r1)), 'Pierna A', 'the name is trimmed');
select is((select array_agg(exercise_id order by position) from public.workout_routine_exercises where routine_id = (select id from r1)),
  array[tests.ex('squat'), tests.ex('deadlift')], 'exercises are stored in order');
select is((select array_agg(position order by position) from public.workout_routine_exercises where routine_id = (select id from r1)),
  array[0, 1]::smallint[], 'positions start at 0');

select is(public.save_routine((select id from r1), 'Pierna A', array[tests.ex('deadlift')]), (select id from r1),
  'updating returns the same id');
select is((select count(*)::int from public.workout_routine_exercises where routine_id = (select id from r1)), 1,
  'update leaves exactly 1 exercise row');
select is((select count(*)::int from public.workout_routines), 1, 'update does not create another routine');

select throws_ok($$ select public.save_routine(null, 'pierna a', array[tests.ex('squat')]) $$, null, 'routine_name_taken', 'a duplicate name (case-insensitive) is rejected');
select throws_ok($$ select public.save_routine(null, 'Vacia', '{}') $$, null, 'routine_empty', 'an empty routine is rejected');
select throws_ok($$ select public.save_routine(null, 'Vacia', null) $$, null, 'routine_empty', 'a null exercise list is rejected');
select throws_ok($$ select public.save_routine(null, 'Grande', tests.catalog(21)) $$, null, 'too_many_exercises', '21 exercises are rejected');
select throws_ok($$ select public.save_routine(null, 'Dup', array[tests.ex('squat'), tests.ex('squat')]) $$, null, 'routine_duplicate_exercise', 'a repeated exercise is rejected');
select throws_ok($$ select public.save_routine(null, 'Ajeno', array['e2000000-0000-0000-0000-000000000002'::uuid]) $$, null, 'exercise_not_found', 'another user''s exercise is rejected');
select throws_ok($$ select public.save_routine(null, 'Arch', array['e2000000-0000-0000-0000-000000000003'::uuid]) $$, null, 'exercise_not_found', 'an archived own exercise is rejected');
select lives_ok($$ select public.save_routine(null, 'Propio', array['e2000000-0000-0000-0000-000000000001'::uuid]) $$, 'an active own exercise is accepted');
select lives_ok($$ select public.save_routine(null, 'Max 20', tests.catalog(20)) $$, '20 exercises are accepted');

select lives_ok($$ select public.save_routine(null, 'R' || g, array[tests.ex('squat')]) from generate_series(1, 7) g $$, 'creates up to 10 routines');
select is((select count(*)::int from public.workout_routines), 10, 'the user now has 10 routines');
select throws_ok($$ select public.save_routine(null, 'Once', array[tests.ex('squat')]) $$, null, 'routine_limit', 'the 11th routine is rejected');
select lives_ok($$ select public.save_routine((select id from r1), 'Renombrada', array[tests.ex('deadlift')]) $$, 'renaming an existing routine at the cap still works');
select is((select name from public.workout_routines where id = (select id from r1)), 'Renombrada', 'the rename took effect');

-- save_workout with a routine
select ok(public.save_workout('c2000000-0000-0000-0000-000000000001', '{legs}', tests.sets(tests.ex('squat'), 5, 80, 1),
  null, null, null, (select id from r1)) is not null, 'save_workout accepts a routine id');
select is((select routine_id from public.workout_sessions where checkin_id = 'c2000000-0000-0000-0000-000000000001'),
  (select id from r1), 'the session stores the routine');
select ok(public.save_workout('c2000000-0000-0000-0000-000000000001', '{legs}', tests.sets(tests.ex('squat'), 6, 80, 1)) is not null,
  'save_workout with 3 args works');
select is((select routine_id from public.workout_sessions where checkin_id = 'c2000000-0000-0000-0000-000000000001'),
  (select id from r1), 'a null routine id with non-empty sets keeps the routine');
select ok(public.save_workout('c2000000-0000-0000-0000-000000000001', '{legs}', '[]') is not null, 'saving an empty workout works');
select is((select routine_id from public.workout_sessions where checkin_id = 'c2000000-0000-0000-0000-000000000001'),
  null, 'an empty workout clears the routine');

-- ============================================================ user 2
select set_config('request.jwt.claims', '{"sub":"a2000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.workout_routines), 0, 'user 2 sees no routines');
select is((select count(*)::int from public.workout_routine_exercises), 0, 'user 2 sees no routine exercises');
select throws_ok($$ select public.save_routine((select id from r1), 'X', array[tests.ex('squat')]) $$, null, 'routine_not_found', 'user 2 cannot update user 1''s routine');
select throws_ok($$ select public.delete_routine((select id from r1)) $$, null, 'routine_not_found', 'user 2 cannot delete user 1''s routine');
select lives_ok($$ select public.save_routine(null, 'De B', array[tests.ex('squat')]) $$, 'user 2 can create a routine with the same catalog exercise');
select is((select count(*)::int from public.workout_routines), 1, 'user 2 sees only their own routine');
select throws_ok($$ insert into public.workout_routines (user_id, name) values ('a2000000-0000-0000-0000-000000000002', 'Directo') $$,
  '42501', null, 'direct inserts are denied');

-- back to user 1: a foreign routine id in save_workout
select set_config('request.jwt.claims', '{"sub":"a2000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
reset role;
create temp table r2 as select id from public.workout_routines where user_id = 'a2000000-0000-0000-0000-000000000002';
grant all on r2 to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a2000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select throws_ok($$ select public.save_workout('c2000000-0000-0000-0000-000000000001', '{legs}', '[]', null, null, null, (select id from r2)) $$,
  null, 'routine_not_found', 'save_workout rejects a routine of another user');

-- delete_routine keeps the session
select public.save_workout('c2000000-0000-0000-0000-000000000001', '{legs}', tests.sets(tests.ex('squat'), 5, 80, 1),
  null, null, null, (select id from r1));
select lives_ok($$ select public.delete_routine((select id from r1)) $$, 'delete_routine removes an own routine');
select is((select count(*)::int from public.workout_routines where id = (select id from r1)), 0, 'the routine is gone');
select is((select count(*)::int from public.workout_routine_exercises where routine_id = (select id from r1)), 0, 'its exercise rows are gone');
select is((select count(*)::int from public.workout_sessions where checkin_id = 'c2000000-0000-0000-0000-000000000001'), 1, 'the session survives');
select is((select routine_id from public.workout_sessions where checkin_id = 'c2000000-0000-0000-0000-000000000001'), null, 'the session routine_id is null');

select * from finish();
rollback;
