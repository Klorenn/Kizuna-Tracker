begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- table shape and privileges
select has_table('public', 'app_settings', 'app_settings exists');
select ok((select relrowsecurity from pg_class where oid = 'public.app_settings'::regclass), 'app_settings enforces RLS');
select ok(not has_table_privilege('anon', 'public.app_settings', 'SELECT')
  and not has_table_privilege('anon', 'public.app_settings', 'INSERT')
  and not has_table_privilege('anon', 'public.app_settings', 'UPDATE')
  and not has_table_privilege('anon', 'public.app_settings', 'DELETE'), 'anon has no privileges on app_settings');
select ok(not has_table_privilege('authenticated', 'public.app_settings', 'SELECT')
  and not has_table_privilege('authenticated', 'public.app_settings', 'INSERT')
  and not has_table_privilege('authenticated', 'public.app_settings', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.app_settings', 'DELETE'), 'authenticated has no privileges on app_settings');
select ok(has_table_privilege('service_role', 'public.app_settings', 'SELECT')
  and has_table_privilege('service_role', 'public.app_settings', 'UPDATE'), 'service_role reads and updates app_settings');

-- seeded single row with safe defaults
select is((select count(*)::int from public.app_settings), 1, 'one seeded row');
select results_eq(
  $$ select announcement_active, announcement_tone, maintenance, signups_open, min_android_version from public.app_settings $$,
  $$ values (false, 'info'::text, false, true, null::text) $$,
  'defaults: nothing on, signups open');
select throws_ok($$ insert into public.app_settings (id) values (true) $$, '23505', null, 'a second row is refused');
select throws_ok($$ insert into public.app_settings (id) values (false) $$, '23514', null, 'id must be true');

-- checks
select throws_ok($$ update public.app_settings set announcement_text = repeat('x', 201) $$, '23514', null, 'announcement capped at 200');
select lives_ok($$ update public.app_settings set announcement_text = repeat('x', 200) $$, '200-char announcement fits');
select throws_ok($$ update public.app_settings set announcement_tone = 'danger' $$, '23514', null, 'tone is info or warning');
select throws_ok($$ update public.app_settings set maintenance_message = repeat('x', 201) $$, '23514', null, 'maintenance message capped at 200');
select throws_ok($$ update public.app_settings set min_android_version = '1.2' $$, '23514', null, 'min version must be x.y.z');
select throws_ok($$ update public.app_settings set min_android_version = '1.2.3-beta' $$, '23514', null, 'no pre-release suffix');
select lives_ok($$ update public.app_settings set min_android_version = '1.10.4' $$, 'a semver min version fits');
select throws_ok($$ update public.app_settings set announcement_active = true, announcement_text = null $$, '23514', null, 'an active announcement needs text');

-- get_app_settings
select ok(has_function_privilege('anon', 'public.get_app_settings()', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.get_app_settings()', 'EXECUTE'), 'anon and authenticated can call get_app_settings');
select ok((select prosecdef from pg_proc where oid = 'public.get_app_settings()'::regprocedure), 'get_app_settings is security definer');

update public.app_settings set announcement_text = 'Hola', announcement_tone = 'warning', announcement_active = true,
  maintenance = true, maintenance_message = 'Volvemos pronto', signups_open = false, min_android_version = '1.1.5',
  updated_by = null, updated_at = now();

set local role anon;
select results_eq(
  $$ select announcement_text, announcement_tone, announcement_active, maintenance, maintenance_message, signups_open, min_android_version from public.get_app_settings() $$,
  $$ values ('Hola'::text, 'warning'::text, true, true, 'Volvemos pronto'::text, false, '1.1.5'::text) $$,
  'anon reads the public fields');
select throws_ok($$ select * from public.app_settings $$, '42501', null, 'anon cannot select the table');
select throws_ok($$ update public.app_settings set maintenance = false $$, '42501', null, 'anon cannot update the table');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"ad000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*)::int from public.get_app_settings()), 1, 'authenticated reads one row');
select throws_ok($$ select * from public.app_settings $$, '42501', null, 'authenticated cannot select the table');
reset role;

select is(pg_get_function_result('public.get_app_settings()'::regprocedure),
  'TABLE(announcement_text text, announcement_tone text, announcement_active boolean, maintenance boolean, maintenance_message text, signups_open boolean, min_android_version text)',
  'returns only the public fields');

-- signups guard on auth.users and the audit action
select throws_ok($$ insert into auth.users (id, email) values ('a5000000-0000-0000-0000-000000000001', 'closed@example.com') $$,
  'P0001', 'signups_closed', 'closed signups refuse new auth users');
update public.app_settings set signups_open = true;
select lives_ok($$ insert into auth.users (id, email) values ('a5000000-0000-0000-0000-000000000002', 'open@example.com') $$, 'open signups accept new auth users');

insert into auth.users (id, email) values ('a5000000-0000-0000-0000-000000000003', 'adm@example.com');
select lives_ok($$ insert into public.admin_actions (admin_id, target_user_id, action, detail) values ('a5000000-0000-0000-0000-000000000003', 'a5000000-0000-0000-0000-000000000003', 'update_settings', 'Mantenimiento: activado') $$, 'admin_actions accepts update_settings');
select lives_ok($$ insert into public.admin_actions (admin_id, target_user_id, action) values ('a5000000-0000-0000-0000-000000000003', 'a5000000-0000-0000-0000-000000000003', 'delete_habit') $$, 'existing actions still accepted');

select * from finish();
rollback;
