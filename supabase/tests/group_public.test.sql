begin;
-- Public groups (Task 9): visibility, explore, public preview, public join.
-- Own fixtures. Everything is rolled back.
create extension if not exists pgtap with schema extensions;
select plan(69);

create schema tests;
create function tests.u(n int) returns uuid language sql immutable as $f$
  select ('e4900000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $f$;
create function tests.h(u int, k int) returns uuid language sql immutable as $f$
  select ('b4900000-0000-0000-' || lpad(u::text, 4, '0') || '-' || lpad(k::text, 12, '0'))::uuid $f$;
create function tests.login(n int) returns void language sql as $f$
  select set_config('request.jwt.claims', json_build_object('sub', tests.u(n), 'role', 'authenticated')::text, true) $f$;
create table tests.ctx (k text primary key, v uuid);
create function tests.save(key text, val uuid) returns uuid language plpgsql security definer as $f$
begin insert into tests.ctx (k, v) values (key, val) on conflict (k) do update set v = excluded.v; return val; end $f$;
create function tests.g(k text) returns uuid language sql stable security definer as $f$
  select v from tests.ctx where ctx.k = $1 $f$;
create function tests.marca(n text, i text, t int, p boolean) returns jsonb language sql immutable as $f$
  select jsonb_build_object('kind', 'marca', 'name', n, 'icon', i, 'targetPerWeek', t, 'requiresPhoto', p) $f$;
create function tests.live_reto(gid uuid) returns uuid language sql stable security definer as $f$
  select r.id from public.group_retos r
  where r.group_id = gid and (r.archived_at is null or r.archived_at > now())
  order by r.sort_order, r.created_at, r.id limit 1 $f$;
create function tests.links_one(gid uuid, habit uuid) returns jsonb language sql stable security definer as $f$
  select jsonb_build_array(jsonb_build_object('reto_id', tests.live_reto(gid), 'habit_id', habit)) $f$;
create function tests.denied(r text, stmt text) returns boolean language plpgsql as $f$
begin
  execute format('set local role %I', r);
  begin
    execute stmt;
  exception when insufficient_privilege then
    reset role; return true;
  when others then
    reset role; return false;
  end;
  reset role;
  return false;
end $f$;
grant usage on schema tests to authenticated, anon, service_role;
grant execute on all functions in schema tests to authenticated, anon, service_role;
grant select on tests.ctx to authenticated, anon;

-- ===================================================== A. structure, grants, RLS
select has_column('public', 'groups', 'visibility', 'A1 groups.visibility exists');
select col_not_null('public', 'groups', 'visibility', 'A2 groups.visibility is not null');
select col_default_is('public', 'groups', 'visibility', 'private', 'A3 groups.visibility defaults to private');
select has_index('public', 'groups', 'groups_public_live_idx', 'A4 public live groups are indexed');
select has_function('public', 'set_group_visibility', array['uuid', 'text'], 'A4b set_group_visibility exists');
select has_function('public', 'explore_groups', array['text', 'integer', 'integer'], 'A4c explore_groups exists');
select has_function('public', 'group_public_preview', array['uuid'], 'A4d group_public_preview exists');
select has_function('public', 'join_public_group', array['uuid', 'jsonb'], 'A4e join_public_group exists');
select is((select count(*)::int from information_schema.role_table_grants
  where table_schema = 'public' and table_name = 'groups' and grantee in ('anon', 'authenticated', 'PUBLIC')), 0,
  'A5 clients still have no grant on groups');
select ok(tests.denied('authenticated', 'select visibility from public.groups limit 1'),
  'A6 authenticated cannot SELECT groups.visibility');
select is((select bool_and(has_function_privilege('authenticated', p, 'execute')
                           and not has_function_privilege('anon', p, 'execute')
                           and not has_function_privilege('public', p, 'execute'))
  from unnest(array[
    'public.set_group_visibility(uuid,text)',
    'public.explore_groups(text,integer,integer)',
    'public.group_public_preview(uuid)',
    'public.join_public_group(uuid,jsonb)']) p),
  true, 'A7 the public RPCs are executable by authenticated only');
select is((select count(*)::int from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and p.proname in ('set_group_visibility', 'explore_groups', 'group_public_preview', 'join_public_group')
    and (not p.prosecdef or not coalesce(p.proconfig @> array['search_path=""'], false))), 0,
  'A8 the public RPCs are SECURITY DEFINER with search_path empty');
select ok(tests.denied('anon', $$ select * from public.explore_groups(null, 20, 0) $$),
  'A9 anon cannot execute explore_groups');

-- ===================================================== fixtures
insert into auth.users (id) select tests.u(g) from generate_series(1, 12) g;
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone)
select tests.u(g), 'g49_' || lpad(g::text, 3, '0'), 'U' || g, 'Test', '1990-01-01', now(), 'America/Santiago'
from generate_series(1, 12) g;
insert into public.habits (id, user_id, name, icon, frequency_type, visibility)
select tests.h(u, k), tests.u(u), 'H' || u || '-' || k, 'barbell', 'daily', 'friends'
from generate_series(1, 12) u, generate_series(1, 4) k;

set local role authenticated;
select tests.login(1);
select tests.save('priv', public.create_group('Privado crew', 'barbell', 'salvia', 'Solo invitados', tests.marca('Gym 3 veces', 'barbell', 3, false), tests.h(1, 1)));
select tests.login(2);
select tests.save('alpha', public.create_group('Alpha crew', 'run', 'durazno', 'Grupo alpha', tests.marca('Correr', 'run', 2, false), tests.h(2, 1)));
select tests.login(3);
select tests.save('beta', public.create_group('Beta crew', 'camera', 'lavanda', 'Grupo beta', tests.marca('Foto gym', 'camera', 4, false), tests.h(3, 1)));
select tests.login(4);
select tests.save('old', public.create_group('Viejo crew', 'barbell', 'arena', null, tests.marca('Gym', 'barbell', 3, false), tests.h(4, 1)));
reset role;

select is((select visibility from public.groups where id = tests.g('priv')), 'private',
  'A10 a newly created group stays private');
select is((select count(*)::int from public.groups where id in (tests.g('priv'), tests.g('alpha'), tests.g('beta'), tests.g('old')) and visibility <> 'private'), 0,
  'A11 existing rows stay private until an admin switches them');

-- ===================================================== B. set_group_visibility
set local role authenticated;
select tests.login(6);
select throws_ok(
  format($$ select public.set_group_visibility(%L, 'public') $$, tests.g('alpha')),
  'P0001', 'group_not_found', 'B1 a stranger cannot switch visibility');
select tests.login(2);
select lives_ok(
  format($$ select public.set_group_visibility(%L, 'public') $$, tests.g('alpha')),
  'B2 an admin can make a group public');
select tests.login(3);
select lives_ok(
  format($$ select public.set_group_visibility(%L, 'public') $$, tests.g('beta')),
  'B3 a second admin can make a group public');
select tests.login(4);
select public.set_group_visibility(tests.g('old'), 'public');
reset role;
update public.groups set archived_at = now() where id = tests.g('old');

set local role authenticated;
select tests.login(2);
select throws_ok(
  format($$ select public.set_group_visibility(%L, 'friends') $$, tests.g('alpha')),
  'P0001', 'invalid_group', 'B4 visibility must be private or public');
reset role;
select is((select visibility from public.groups where id = tests.g('alpha')), 'public',
  'B5 the admin switch persisted');
select is((select visibility from public.groups where id = tests.g('priv')), 'private',
  'B6 the private group is unchanged');

-- a member who is not an admin
set local role authenticated;
select tests.login(5);
select public.join_public_group(tests.g('beta'), tests.links_one(tests.g('beta'), tests.h(5, 1)));
select throws_ok(
  format($$ select public.set_group_visibility(%L, 'private') $$, tests.g('beta')),
  'P0001', 'not_group_admin', 'B7 a member who is not an admin cannot switch visibility');
reset role;

-- ===================================================== C. explore_groups
set local role authenticated;
select tests.login(6);
select is((select count(*)::int from public.explore_groups(null, 20, 0) e where e.id = tests.g('priv')), 0,
  'C1 a private group is absent from explore_groups');
select is((select count(*)::int from public.explore_groups(null, 20, 0) e where e.id = tests.g('alpha')), 1,
  'C2 a public group is present in explore_groups');
select is((select count(*)::int from public.explore_groups(null, 20, 0) e where e.id = tests.g('old')), 0,
  'C3 an archived public group is absent from explore_groups');
select is((select count(*)::int from public.explore_groups('zzzz-no-match', 20, 0) e where e.id in (tests.g('alpha'), tests.g('beta'))), 0,
  'C4 a name query that matches nothing hides the public groups');
select is((select count(*)::int from public.explore_groups('Alpha', 20, 0) e where e.id = tests.g('alpha')), 1,
  'C5 explore_groups searches by name');
select is((select count(*)::int from public.explore_groups('beta', 20, 0) e where e.id = tests.g('beta')), 1,
  'C6 the name search is case-insensitive');

select ok(
  (select e.retos is not null and jsonb_typeof(e.retos) = 'array' and jsonb_array_length(e.retos) = 1
     from public.explore_groups(null, 20, 0) e where e.id = tests.g('alpha')),
  'C7 explore_groups returns the live retos');
select is((select e.member_count from public.explore_groups(null, 20, 0) e where e.id = tests.g('beta')), 2,
  'C8 explore_groups returns member_count');
select is((select e.full from public.explore_groups(null, 20, 0) e where e.id = tests.g('alpha')), false,
  'C9 a group under 50 members is not full');
select is((select e.name from public.explore_groups(null, 20, 0) e where e.id = tests.g('alpha')), 'Alpha crew',
  'C10 explore_groups returns the group name');
select is((select e.description from public.explore_groups(null, 20, 0) e where e.id = tests.g('alpha')), 'Grupo alpha',
  'C11 explore_groups returns the description');

select is(
  (select array_agg(u.n order by u.ord)
     from pg_proc p
     join pg_namespace ns on ns.oid = p.pronamespace
     cross join lateral unnest(p.proargnames, p.proargmodes) with ordinality as u(n, m, ord)
    where ns.nspname = 'public' and p.proname = 'explore_groups' and u.m = 't'),
  array['id', 'name', 'icon', 'color', 'description', 'retos', 'member_count', 'full']::text[],
  'C12 explore_groups returns only the listed fields, never member names');
reset role;
select results_eq(
  $$ select e.id from public.explore_groups(null, 50, 0) e
      where e.id in (tests.g('alpha'), tests.g('beta')) $$,
  $$ select g.id
       from public.groups g
       cross join lateral (select count(*)::int as c from public.group_members m where m.group_id = g.id and m.left_at is null) n
      where g.id in (tests.g('alpha'), tests.g('beta'))
      order by n.c desc, g.name $$,
  'C13 explore_groups orders by member_count desc, name');
set local role authenticated;
select tests.login(6);
select is(
  (select e.id from public.explore_groups(null, 50, 0) e
    where e.id in (tests.g('alpha'), tests.g('beta'))
    limit 1),
  tests.g('beta'),
  'C14 the larger public group comes first');
reset role;

-- ===================================================== D. preview and member-only reads
set local role authenticated;
select tests.login(6);
select is((select p.name from public.group_public_preview(tests.g('alpha')) p), 'Alpha crew',
  'D1 group_public_preview returns a public group');
select is(
  (select array_agg(u.n order by u.ord)
     from pg_proc p
     join pg_namespace ns on ns.oid = p.pronamespace
     cross join lateral unnest(p.proargnames, p.proargmodes) with ordinality as u(n, m, ord)
    where ns.nspname = 'public' and p.proname = 'group_public_preview' and u.m = 't'),
  array['id', 'name', 'icon', 'color', 'description', 'retos', 'member_count', 'full']::text[],
  'D2 group_public_preview returns the same fields, never member names');
select throws_ok(
  format($$ select * from public.group_public_preview(%L) $$, tests.g('priv')),
  'P0001', 'group_not_found', 'D3 preview of a private group is group_not_found');
select throws_ok(
  format($$ select * from public.group_public_preview(%L) $$, tests.g('old')),
  'P0001', 'group_not_found', 'D4 preview of an archived public group is group_not_found');
select throws_ok(
  format($$ select * from public.group_detail(%L) $$, tests.g('alpha')),
  'P0001', 'group_not_found', 'D5 stranger group_detail on a public group is group_not_found');
select throws_ok(
  format($$ select * from public.group_board(%L) $$, tests.g('alpha')),
  'P0001', 'group_not_found', 'D6 stranger group_board on a public group is group_not_found');
select throws_ok(
  format($$ select * from public.group_wall(%L) $$, tests.g('alpha')),
  'P0001', 'group_not_found', 'D7 stranger group_wall on a public group is group_not_found');
reset role;

-- ===================================================== E. join_public_group
set local role authenticated;
select tests.login(6);
select is(public.join_public_group(tests.g('priv'), tests.links_one(tests.g('priv'), tests.h(6, 1))), null,
  'E1 join_public_group of a private group is null');
select is(public.join_public_group(tests.g('old'), tests.links_one(tests.g('old'), tests.h(6, 1))), null,
  'E2 join_public_group of an archived group is null');
select is(public.join_public_group(tests.g('alpha'), tests.links_one(tests.g('alpha'), tests.h(6, 1))), tests.g('alpha'),
  'E3 join_public_group works');
select throws_ok(
  format($$ select public.join_public_group(%L, %L::jsonb) $$, tests.g('alpha'), tests.links_one(tests.g('alpha'), tests.h(6, 2))),
  'P0001', 'already_member', 'E4 joining a public group twice raises already_member');
select tests.login(7);
select throws_ok(
  format($$ select public.join_public_group(%L, '[]'::jsonb) $$, tests.g('alpha')),
  'P0001', 'habit_not_eligible', 'E5 join_public_group requires one link per live reto');
select throws_ok(
  format($$ select public.join_public_group(%L, %L::jsonb) $$, tests.g('alpha'),
         jsonb_build_array(jsonb_build_object('reto_id', tests.live_reto(tests.g('alpha')), 'habit_id', tests.h(7, 1)))
         || jsonb_build_array(jsonb_build_object('reto_id', tests.live_reto(tests.g('alpha')), 'habit_id', tests.h(7, 2)))),
  'P0001', 'habit_not_eligible', 'E6 extra links are refused');
reset role;

-- invite join still works on a public group
set local role authenticated;
select tests.login(2);
create temp table t_codes (code text);
grant all on t_codes to authenticated;
insert into t_codes select public.create_group_invite(tests.g('alpha'));
select tests.login(8);
select is(public.join_group((select code from t_codes), tests.links_one(tests.g('alpha'), tests.h(8, 1))), tests.g('alpha'),
  'E7 invite join still works on a public group');
reset role;

-- ===================================================== F. rate limit like invite joins
set local role authenticated;
select tests.login(9);
select is(public.join_public_group(tests.u(99), '[]'::jsonb), null, 'F1 failed public join ' || g || ' is null')
  from generate_series(1, 10) g;
reset role;
select is((select count(*)::int from public.group_join_attempts where user_id = tests.u(9)), 10,
  'F2 ten failed public joins recorded ten attempts');
set local role authenticated;
select tests.login(9);
select throws_ok(
  format($$ select public.join_public_group(%L, %L::jsonb) $$, tests.g('alpha'), tests.links_one(tests.g('alpha'), tests.h(9, 1))),
  'P0001', 'too_many_attempts', 'F3 the eleventh public join raises too_many_attempts');
reset role;
select is((select count(*)::int from public.group_join_attempts where user_id = tests.u(9)), 10,
  'F4 a refused call records nothing');

-- ===================================================== G. switching back to private
set local role authenticated;
select tests.login(2);
select public.set_group_visibility(tests.g('alpha'), 'private');
select tests.login(6);
select is((select count(*)::int from public.explore_groups(null, 20, 0) e where e.id = tests.g('alpha')), 0,
  'G1 switching to private removes the group from explore at once');
select throws_ok(
  format($$ select * from public.group_public_preview(%L) $$, tests.g('alpha')),
  'P0001', 'group_not_found', 'G2 preview of a group switched back to private is group_not_found');
reset role;
select is((select public.groups_member_role(tests.u(6), tests.g('alpha'))), 'member',
  'G3 current members stay after the group becomes private');

-- ===================================================== H. caps
-- fill beta to 50 with users 10-12 plus extra generated members created as postgres
-- Use remaining fixture users and extra rows inserted as postgres to reach 50.
reset role;
insert into auth.users (id) select ('e4900000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid from generate_series(13, 70) g;
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone)
select ('e4900000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'g49_' || lpad(g::text, 3, '0'), 'U' || g, 'Test', '1990-01-01', now(), 'America/Santiago'
from generate_series(13, 70) g;
insert into public.habits (id, user_id, name, icon, frequency_type, visibility)
select ('b4900000-0000-0000-' || lpad(g::text, 4, '0') || '-' || lpad(1::text, 12, '0'))::uuid,
       ('e4900000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'H' || g || '-1', 'barbell', 'daily', 'friends'
from generate_series(13, 70) g;

-- beta currently has admin 3 and member 5
do $$
declare
  i int;
  uid uuid;
  hid uuid;
  mid uuid;
  rid uuid := tests.live_reto(tests.g('beta'));
  gid uuid := tests.g('beta');
  n int;
begin
  select count(*) into n from public.group_members m where m.group_id = gid and m.left_at is null;
  for i in 13 .. 13 + (50 - n) - 1 loop
    uid := tests.u(i);
    hid := tests.h(i, 1);
    insert into public.group_members (group_id, user_id, role, habit_id, joined_on, counts_from)
    values (gid, uid, 'member', hid, current_date, current_date)
    returning id into mid;
    insert into public.group_member_retos (member_id, reto_id, habit_id, is_live)
    values (mid, rid, hid, true);
  end loop;
end $$;

set local role authenticated;
select tests.login(6);
select is((select e.full from public.explore_groups(null, 20, 0) e where e.id = tests.g('beta')), true,
  'H1 a group with 50 members is full');
select tests.login(70);
select throws_ok(
  format($$ select public.join_public_group(%L, %L::jsonb) $$, tests.g('beta'), tests.links_one(tests.g('beta'), tests.h(70, 1))),
  'P0001', 'group_full', 'H2 join_public_group refuses a full group');
reset role;

-- create 10 groups as user 11 with dedicated habits, then join user 12 into each via public join after making them public
insert into public.habits (id, user_id, name, icon, frequency_type, visibility)
select tests.h(11, k), tests.u(11), 'H11-' || k, 'barbell', 'daily', 'friends'
from generate_series(5, 14) k;
insert into public.habits (id, user_id, name, icon, frequency_type, visibility)
select tests.h(12, k), tests.u(12), 'H12-' || k, 'barbell', 'daily', 'friends'
from generate_series(5, 14) k;

set local role authenticated;
select tests.login(11);
select tests.save('lim' || i, public.create_group('Lim ' || i, 'barbell', 'salvia', null, tests.marca('Gym', 'barbell', 3, false), tests.h(11, 4 + i)))
  from generate_series(1, 10) i;
select public.set_group_visibility(tests.g('lim' || i), 'public') from generate_series(1, 10) i;
select tests.login(12);
select public.join_public_group(tests.g('lim' || i), tests.links_one(tests.g('lim' || i), tests.h(12, 4 + i)))
  from generate_series(1, 10) i;
select tests.login(2);
select public.set_group_visibility(tests.g('alpha'), 'public');
select tests.login(12);
select throws_ok(
  format($$ select public.join_public_group(%L, %L::jsonb) $$, tests.g('alpha'), tests.links_one(tests.g('alpha'), tests.h(12, 1))),
  'P0001', 'group_limit', 'H3 join_public_group refuses a person already in 10 live groups');
reset role;

select * from finish();
rollback;
