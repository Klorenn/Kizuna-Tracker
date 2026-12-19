begin;
-- Task 10: group_detail returns visibility to a member. A stranger still gets group_not_found.
create extension if not exists pgtap with schema extensions;
select plan(8);

create schema tests;
create function tests.u(n int) returns uuid language sql immutable as $f$
  select ('e4a00000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $f$;
create function tests.h(u int, k int) returns uuid language sql immutable as $f$
  select ('b4a00000-0000-0000-' || lpad(u::text, 4, '0') || '-' || lpad(k::text, 12, '0'))::uuid $f$;
create function tests.login(n int) returns void language sql as $f$
  select set_config('request.jwt.claims', json_build_object('sub', tests.u(n), 'role', 'authenticated')::text, true) $f$;
create table tests.ctx (k text primary key, v uuid);
create function tests.save(key text, val uuid) returns uuid language plpgsql security definer as $f$
begin insert into tests.ctx (k, v) values (key, val) on conflict (k) do update set v = excluded.v; return val; end $f$;
create function tests.g(k text) returns uuid language sql stable security definer as $f$
  select v from tests.ctx where ctx.k = $1 $f$;
grant usage on schema tests to authenticated, anon, service_role;
grant execute on all functions in schema tests to authenticated, anon, service_role;
grant select on tests.ctx to authenticated, anon;

insert into auth.users (id) values (tests.u(1)), (tests.u(2));
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  (tests.u(1), 'ana_vis', 'Ana', 'Test', '1990-01-01', now(), 'America/Santiago'),
  (tests.u(2), 'beto_vis', 'Beto', 'Test', '1990-01-01', now(), 'America/Santiago');
insert into public.habits (id, user_id, name, icon, frequency_type, visibility) values
  (tests.h(1, 1), tests.u(1), 'Gym', 'barbell', 'daily', 'friends'),
  (tests.h(2, 1), tests.u(2), 'Gym', 'barbell', 'daily', 'friends');

set local role authenticated;
select tests.login(1);
select tests.save('g', public.create_group(
  'Vis crew', 'barbell', 'indigo', null,
  jsonb_build_object('kind', 'marca', 'name', 'Gym', 'icon', 'barbell', 'targetPerWeek', 3, 'requiresPhoto', false),
  tests.h(1, 1)
));

select is((select d.visibility from public.group_detail(tests.g('g')) d), 'private',
  'V1 a new group is private on the member read');
select ok(
  has_function_privilege('authenticated', 'public.group_detail(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.group_detail(uuid)', 'execute'),
  'V2 group_detail stays executable by authenticated only');

select public.set_group_visibility(tests.g('g'), 'public');
select is((select d.visibility from public.group_detail(tests.g('g')) d), 'public',
  'V3 after switching, the member read returns public');

select tests.login(2);
select throws_ok(
  format($$ select * from public.group_detail(%L) $$, tests.g('g')),
  'P0001', 'group_not_found', 'V4 a stranger still gets group_not_found on a public group');

select tests.login(1);
select public.set_group_visibility(tests.g('g'), 'private');
select is((select d.visibility from public.group_detail(tests.g('g')) d), 'private',
  'V5 switching back returns private');

select ok(
  (select pg_catalog.pg_get_function_result(p.oid) like '%visibility text%'
     from pg_catalog.pg_proc p
     join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'group_detail'),
  'V6 group_detail returns visibility');

select tests.login(2);
select throws_ok(
  format($$ select public.set_group_visibility(%L, 'public') $$, tests.g('g')),
  'P0001', 'group_not_found', 'V7 a stranger cannot switch visibility');

reset role;
select ok(
  not has_table_privilege('authenticated', 'public.groups', 'select'),
  'V8 clients still cannot select groups');

select * from finish();
rollback;
