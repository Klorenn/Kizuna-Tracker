begin;
-- Group retos (Task 2): tables, checks, RLS, privileges, and the backfill of today's
-- one commitment per group. Own fixtures. Everything is rolled back.
create extension if not exists pgtap with schema extensions;
select plan(76);

create schema tests;
create function tests.u(n int) returns uuid language sql immutable as $f$
  select ('e4200000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $f$;
create function tests.h(u int, k int) returns uuid language sql immutable as $f$
  select ('b4200000-0000-0000-' || lpad(u::text, 4, '0') || '-' || lpad(k::text, 12, '0'))::uuid $f$;
create function tests.today() returns date language sql stable as $f$
  select (now() at time zone 'America/Santiago')::date $f$;
create function tests.nm() returns date language sql stable as $f$
  select tests.today() + (8 - extract(isodow from tests.today())::int) $f$;
create function tests.wk() returns date language sql stable as $f$
  select date_trunc('week', now() at time zone 'America/Santiago')::date $f$;
create function tests.login(n int) returns void language sql as $f$
  select set_config('request.jwt.claims', json_build_object('sub', tests.u(n), 'role', 'authenticated')::text, true) $f$;
create table tests.ctx (k text primary key, v uuid);
create function tests.save(key text, val uuid) returns uuid language plpgsql security definer as $f$
begin insert into tests.ctx (k, v) values (key, val) on conflict (k) do update set v = excluded.v; return val; end $f$;
create function tests.g(k text) returns uuid language sql stable security definer as $f$
  select v from tests.ctx where ctx.k = $1 $f$;
create function tests.marca(n text, i text, t int, p boolean) returns jsonb language sql immutable as $f$
  select jsonb_build_object('kind', 'marca', 'name', n, 'icon', i, 'targetPerWeek', t, 'requiresPhoto', p) $f$;
create function tests.cantidad(n text, i text, u text, tgt numeric, stp numeric) returns jsonb language sql immutable as $f$
  select jsonb_build_object(
    'kind', 'cantidad', 'name', n, 'icon', i,
    'quantity', jsonb_build_object('unit', u, 'label', null, 'target', tgt, 'step', stp, 'display', 'base', 'glassMl', 250)
  ) $f$;
create function tests.live_reto(gid uuid) returns uuid language sql stable security definer as $f$
  select r.id from public.group_retos r
  where r.group_id = gid and (r.archived_at is null or r.archived_at > now())
  order by r.sort_order, r.created_at, r.id limit 1 $f$;
create function tests.links_one(code text, habit uuid) returns jsonb language plpgsql stable security definer as $f$
declare gid uuid;
begin
  select i.group_id into gid from public.group_invites i where i.code = public.groups_normalize_code(code);
  return jsonb_build_array(jsonb_build_object('reto_id', tests.live_reto(gid), 'habit_id', habit));
end $f$;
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
select has_table('public', 'group_retos', 'group_retos exists');
select has_table('public', 'group_member_retos', 'group_member_retos exists');
select is((select count(*)::int from pg_class where relnamespace = 'public'::regnamespace and relrowsecurity
  and relname in ('group_retos', 'group_member_retos')), 2,
  'A3 both reto tables have row level security on');
select is((select count(*)::int from pg_policy p
  join pg_class c on c.oid = p.polrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname in ('group_retos', 'group_member_retos')), 0,
  'A4 the reto tables have no policy (RLS is a second wall behind the missing grants)');
select is((select count(*)::int from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC')
    and table_name in ('group_retos', 'group_member_retos')), 0,
  'A5 no client role holds any privilege on the reto tables');
select is((select bool_and(tests.denied(r, format('select 1 from public.%I limit 1', t)))
  from unnest(array['group_retos', 'group_member_retos']) t, unnest(array['authenticated', 'anon']) r),
  true, 'A6 authenticated and anon cannot SELECT either reto table');
select is((select bool_and(tests.denied(r, format('insert into public.%I default values', t)))
  from unnest(array['group_retos', 'group_member_retos']) t, unnest(array['authenticated', 'anon']) r),
  true, 'A7 authenticated and anon cannot INSERT into either reto table');
select ok(tests.denied('authenticated', 'select 1 from public.group_retos limit 1'),
  'A8 authenticated cannot select from group_retos');
select has_column('public', 'groups', 'commitment_name', 'groups.commitment_name stays');
select has_column('public', 'groups', 'commitment_icon', 'groups.commitment_icon stays');
select has_column('public', 'groups', 'target_per_week', 'groups.target_per_week stays');
select has_column('public', 'groups', 'requires_photo', 'groups.requires_photo stays');
select has_column('public', 'groups', 'next_commitment_name', 'groups.next_commitment_name stays');
select has_column('public', 'group_retos', 'approvals_needed', 'group_retos.approvals_needed exists');
select has_index('public', 'group_retos', 'group_retos_live_group_idx', 'live retos are indexed by group_id');
select has_index('public', 'group_member_retos', 'group_member_retos_live_habit_key', 'live habit links are unique');

-- ===================================================== fixtures (as postgres, then old RPCs)
insert into auth.users (id) select tests.u(g) from generate_series(1, 5) g;
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone)
select tests.u(g), 'g42_' || lpad(g::text, 3, '0'), 'U' || g, 'Test', '1990-01-01', now(), 'America/Santiago'
from generate_series(1, 5) g;
insert into public.habits (id, user_id, name, icon, frequency_type, requires_photo, visibility)
select tests.h(u, k), tests.u(u), 'H' || u || '-' || k, 'barbell', 'daily', k = 2, 'friends'
from generate_series(1, 5) u, generate_series(1, 3) k;

set local role authenticated;
select tests.login(1);
select tests.save('g1', public.create_group('Gym crew', 'barbell', 'salvia', 'Vamos juntos', tests.marca('Gym 3 veces', 'barbell', 3, false), tests.h(1, 1)));
select public.set_group_commitment(tests.g('g1'), 'Gym diario', 'barbell', 7, false);
select tests.login(2);
select tests.save('g2', public.create_group('Foto crew', 'camera', 'durazno', null, tests.marca('Foto gym', 'camera', 4, true), tests.h(2, 2)));
reset role;

-- a membership that left still keeps habit_id; the backfill copies it as a non-live link
select tests.login(3);
set local role authenticated;
select tests.save('g3', public.create_group('Salida', 'run', 'lavanda', null, tests.marca('Correr', 'run', 2, false), tests.h(3, 1)));
reset role;
update public.group_members
set left_at = now(), left_reason = 'left', is_live = false
where group_id = tests.g('g3') and user_id = tests.u(3);
update public.group_member_retos l
set is_live = false
from public.group_members m
where l.member_id = m.id and m.group_id = tests.g('g3') and m.user_id = tests.u(3);

-- ===================================================== B. first reto of groups created through the new RPC
select is(
  (select count(*)::int from public.group_retos r
    where r.group_id = tests.g('g1') and r.archived_at is null),
  1, 'B1 a group created with a marca reto has exactly one live reto');
select is(
  (select r.kind from public.group_retos r where r.group_id = tests.g('g1') and r.archived_at is null),
  'marca', 'B2 that live reto is marca');
select is(
  (select row(r.name, r.icon, r.target_per_week, r.requires_photo, r.approvals_needed)::text
     from public.group_retos r where r.group_id = tests.g('g1') and r.archived_at is null),
  row('Gym 3 veces', 'barbell', 3, false, 1)::text,
  'B3 the live marca reto copies the current commitment and approvals_needed 1');
select is(
  (select row(r.quantity_unit, r.quantity_label, r.quantity_target, r.quantity_step, r.quantity_display, r.glass_ml)::text
     from public.group_retos r where r.group_id = tests.g('g1') and r.archived_at is null),
  row(null, null, null, null, null, null)::text,
  'B4 a marca reto leaves every quantity column null');
select is(
  (select row(r.next_name, r.next_icon, r.next_target_per_week, r.next_requires_photo, r.next_effective_from)::text
     from public.group_retos r where r.group_id = tests.g('g1') and r.archived_at is null),
  row('Gym diario', 'barbell', 7, false, tests.nm())::text,
  'B5 a pending commitment change is copied onto the reto');
select is(
  (select r.approvals_needed from public.group_retos r where r.group_id = tests.g('g2') and r.archived_at is null),
  1, 'B6 an existing photo group is backfilled to approvals_needed 1');
select is(
  (select r.requires_photo from public.group_retos r where r.group_id = tests.g('g2') and r.archived_at is null),
  true, 'B7 the photo flag is copied');
select is(
  (select count(*)::int from public.group_member_retos l
     join public.group_members m on m.id = l.member_id
     join public.group_retos r on r.id = l.reto_id
    where m.group_id = tests.g('g1') and m.habit_id is not null and l.habit_id = m.habit_id
      and r.group_id = m.group_id),
  1, 'B8 the creator membership with a habit_id has one reto link');
select is(
  (select l.is_live from public.group_member_retos l
     join public.group_members m on m.id = l.member_id
    where m.group_id = tests.g('g1') and m.user_id = tests.u(1)),
  true, 'B9 a live membership keeps a live reto link');
select is(
  (select l.is_live from public.group_member_retos l
     join public.group_members m on m.id = l.member_id
    where m.group_id = tests.g('g3') and m.user_id = tests.u(3)),
  false, 'B10 a membership that left keeps a non-live reto link');
select is(
  (select g.commitment_name from public.groups g where g.id = tests.g('g1')),
  'Gym 3 veces', 'B11 groups.commitment_name stays in place after the backfill');

-- ===================================================== C. checks
select throws_ok(
  $$ insert into public.group_retos (group_id, kind, name, icon, target_per_week, requires_photo, quantity_unit)
     values (tests.g('g1'), 'marca', 'Bad', 'barbell', 3, false, 'times') $$,
  '23514', null, 'C1 marca refuses a quantity unit');
select throws_ok(
  $$ insert into public.group_retos (group_id, kind, name, icon, target_per_week, requires_photo)
     values (tests.g('g1'), 'marca', 'Bad', 'barbell', 8, false) $$,
  '23514', null, 'C2 marca refuses target_per_week outside 1..7');
select throws_ok(
  $$ insert into public.group_retos (group_id, kind, name, icon, requires_photo, quantity_unit, quantity_target, quantity_step, quantity_display, glass_ml)
     values (tests.g('g1'), 'cantidad', 'Flexiones', 'target', true, 'times', 1, 1, 'base', 250) $$,
  '23514', null, 'C3 cantidad refuses requires_photo');
select throws_ok(
  $$ insert into public.group_retos (group_id, kind, name, icon, target_per_week, requires_photo, quantity_unit, quantity_target, quantity_step, quantity_display, glass_ml)
     values (tests.g('g1'), 'cantidad', 'Flexiones', 'target', 7, false, 'times', 1, 1, 'base', 250) $$,
  '23514', null, 'C4 cantidad refuses target_per_week');
select throws_ok(
  $$ insert into public.group_retos (group_id, kind, name, icon, requires_photo)
     values (tests.g('g1'), 'cantidad', 'Flexiones', 'target', false) $$,
  '23514', null, 'C5 cantidad refuses missing quantity columns');
select lives_ok(
  $$ insert into public.group_retos (group_id, kind, name, icon, requires_photo, quantity_unit, quantity_target, quantity_step, quantity_display, glass_ml, sort_order)
     values (tests.g('g1'), 'cantidad', 'Flexiones', 'target', false, 'times', 1, 1, 'base', 250, 1) $$,
  'C6 a cantidad reto with quantity columns and no photo is accepted');
select throws_ok(
  $$ insert into public.group_retos (group_id, kind, name, icon, target_per_week, requires_photo, approvals_needed)
     values (tests.g('g1'), 'marca', 'Foto', 'camera', 3, true, 0) $$,
  '23514', null, 'C7 approvals_needed refuses 0');
select throws_ok(
  $$ insert into public.group_retos (group_id, kind, name, icon, target_per_week, requires_photo, approvals_needed)
     values (tests.g('g1'), 'marca', 'Foto', 'camera', 3, true, 11) $$,
  '23514', null, 'C8 approvals_needed refuses 11');
select throws_ok(
  $$ insert into public.group_member_retos (member_id, reto_id, habit_id, is_live)
     select m.id, r.id, m.habit_id, true
     from public.group_members m
     join public.group_retos r on r.group_id = m.group_id and r.archived_at is null and r.kind = 'marca'
     where m.group_id = tests.g('g1') and m.user_id = tests.u(1) $$,
  '23505', null, 'C9 a live membership cannot link the same reto twice');
select throws_ok(
  $$ insert into public.group_member_retos (member_id, reto_id, habit_id, is_live)
     select m.id, r.id, tests.h(1, 1), true
     from public.group_members m
     join public.group_retos r on r.group_id = m.group_id and r.kind = 'cantidad'
     where m.group_id = tests.g('g1') and m.user_id = tests.u(1) $$,
  '23505', null, 'C10 a live habit cannot link two retos');
select throws_ok(
  $$ insert into public.group_retos (group_id, kind, name, icon, requires_photo, quantity_unit, quantity_target, quantity_step, quantity_display, glass_ml, sort_order)
     values (tests.g('g1'), 'cantidad', 'Flexiones', 'target', false, 'times', 1.5, 1, 'base', 250, 2) $$,
  '23514', null, 'C11 cantidad times refuses a fractional target');
select throws_ok(
  $$ insert into public.group_retos (group_id, kind, name, icon, requires_photo, quantity_unit, quantity_target, quantity_step, quantity_display, glass_ml, sort_order)
     values (tests.g('g1'), 'cantidad', 'Flexiones', 'target', false, 'times', 2, 0.5, 'base', 250, 2) $$,
  '23514', null, 'C12 cantidad times refuses a fractional step');
select lives_ok(
  $$ insert into public.group_retos (group_id, kind, name, icon, requires_photo, quantity_unit, quantity_target, quantity_step, quantity_display, glass_ml, sort_order)
     values (tests.g('g1'), 'cantidad', 'Correr', 'run', false, 'km', 1.5, 0.5, 'base', 250, 3) $$,
  'C13 cantidad km accepts a fractional target and step');
select throws_ok(
  $$ update public.group_retos r
     set next_name = 'Flexiones', next_icon = 'target', next_effective_from = tests.nm(),
         next_requires_photo = false, next_quantity_unit = 'times', next_quantity_target = 2,
         next_quantity_step = 1, next_glass_ml = 250
     where r.group_id = tests.g('g1') and r.kind = 'cantidad' and r.quantity_unit = 'times' $$,
  '23514', null, 'C14 pending cantidad refuses a missing next_quantity_display');
select throws_ok(
  $$ update public.group_retos r
     set next_name = 'Flexiones', next_icon = 'target', next_effective_from = tests.nm(),
         next_requires_photo = false, next_quantity_unit = 'times', next_quantity_target = 2,
         next_quantity_step = 1, next_quantity_display = 'base'
     where r.group_id = tests.g('g1') and r.kind = 'cantidad' and r.quantity_unit = 'times' $$,
  '23514', null, 'C15 pending cantidad refuses a missing next_glass_ml');
select throws_ok(
  $$ update public.group_retos r
     set next_name = 'Flexiones', next_icon = 'target', next_effective_from = tests.nm(),
         next_requires_photo = false, next_quantity_unit = 'custom', next_quantity_target = 2,
         next_quantity_step = 1, next_quantity_display = 'base', next_glass_ml = 250
     where r.group_id = tests.g('g1') and r.kind = 'cantidad' and r.quantity_unit = 'times' $$,
  '23514', null, 'C16 pending custom cantidad refuses a missing label');
select throws_ok(
  $$ update public.group_retos r
     set next_name = 'Flexiones', next_icon = 'target', next_effective_from = tests.nm(),
         next_requires_photo = false, next_quantity_unit = 'times', next_quantity_target = 1.5,
         next_quantity_step = 1, next_quantity_display = 'base', next_glass_ml = 250
     where r.group_id = tests.g('g1') and r.kind = 'cantidad' and r.quantity_unit = 'times' $$,
  '23514', null, 'C17 pending cantidad times refuses a fractional target');
select lives_ok(
  $$ update public.group_retos r
     set next_name = 'Flexiones', next_icon = 'target', next_effective_from = tests.nm(),
         next_requires_photo = false, next_quantity_unit = 'times', next_quantity_target = 2,
         next_quantity_step = 1, next_quantity_display = 'base', next_glass_ml = 250
     where r.group_id = tests.g('g1') and r.kind = 'cantidad' and r.quantity_unit = 'times' $$,
  'C18 a complete pending cantidad change is accepted');

-- ===================================================== D. one-shot backfill
-- A group inserted in the old shape has no reto until public.groups_backfill_retos() runs.
-- That is the function the migration calls. Task 3 dropped the temporary sync triggers.
insert into public.groups (
  id, name, icon, color, commitment_name, commitment_icon, target_per_week, requires_photo,
  next_commitment_name, next_commitment_icon, next_target_per_week, next_requires_photo,
  next_effective_from, timezone, created_by
) values (
  'd4200000-0000-0000-0000-000000000001', 'Viejo', 'barbell', 'salvia', 'Gym viejo', 'barbell', 5, true,
  'Gym lunes', 'barbell', 3, false, tests.nm(), 'America/Santiago', tests.u(5)
);
insert into public.group_members (group_id, user_id, role, habit_id, joined_on, counts_from)
values (
  'd4200000-0000-0000-0000-000000000001', tests.u(5), 'admin', tests.h(5, 1), tests.today(),
  public.groups_counts_from(tests.today())
);
select is(
  (select count(*)::int from public.group_retos r
    where r.group_id = 'd4200000-0000-0000-0000-000000000001'),
  0, 'D1 an old-shaped group has no reto yet');
select is(
  (select count(*)::int from public.group_member_retos l
     join public.group_members m on m.id = l.member_id
    where m.group_id = 'd4200000-0000-0000-0000-000000000001'),
  0, 'D2 that membership has no reto link yet');

-- Same function the migration calls. A copy of the INSERT here would stay green if the
-- migration backfill were removed.
select public.groups_backfill_retos();

select is(
  (select count(*)::int from public.group_retos r
    where r.group_id = 'd4200000-0000-0000-0000-000000000001' and r.archived_at is null),
  1, 'D3 the one-shot backfill writes exactly one live reto');
select is(
  (select row(r.kind, r.name, r.icon, r.target_per_week, r.requires_photo, r.approvals_needed)::text
     from public.group_retos r
    where r.group_id = 'd4200000-0000-0000-0000-000000000001' and r.archived_at is null),
  row('marca', 'Gym viejo', 'barbell', 5, true, 1)::text,
  'D4 the backfill copies the current commitment and approvals_needed 1');
select is(
  (select row(r.next_name, r.next_icon, r.next_target_per_week, r.next_requires_photo, r.next_effective_from)::text
     from public.group_retos r
    where r.group_id = 'd4200000-0000-0000-0000-000000000001' and r.archived_at is null),
  row('Gym lunes', 'barbell', 3, false, tests.nm())::text,
  'D5 the backfill copies a pending commitment change');
select is(
  (select row(l.habit_id, l.is_live)::text
     from public.group_member_retos l
     join public.group_members m on m.id = l.member_id
     join public.group_retos r on r.id = l.reto_id
    where m.group_id = 'd4200000-0000-0000-0000-000000000001'
      and m.user_id = tests.u(5)
      and r.group_id = m.group_id),
  row(tests.h(5, 1), true)::text,
  'D6 the backfill copies the membership habit link');

-- ===================================================== E. Task 3 RPCs, board, wall, join
insert into auth.users (id) select tests.u(g) from generate_series(6, 10) g;
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone)
select tests.u(g), 'g42_' || lpad(g::text, 3, '0'), 'U' || g, 'Test', '1990-01-01', now(), 'America/Santiago'
from generate_series(6, 10) g;
insert into public.habits (id, user_id, name, icon, frequency_type, visibility, log_type, quantity_unit, quantity_target, quantity_step)
select tests.h(u, 10), tests.u(u), 'Q' || u, 'target', 'daily', 'friends', 'quantity', 'times', 1, 1
from generate_series(6, 10) u;
insert into public.habits (id, user_id, name, icon, frequency_type, visibility)
select tests.h(u, 11), tests.u(u), 'M' || u, 'barbell', 'daily', 'friends'
from generate_series(6, 10) u;

set local role authenticated;
select tests.login(6);
select tests.save('gc', public.create_group('Flex crew', 'target', 'salvia', null, tests.cantidad('Flexiones', 'target', 'times', 1, 1), tests.h(6, 10)));
reset role;
select is(
  (select r.kind from public.group_retos r where r.group_id = tests.g('gc') and r.archived_at is null),
  'cantidad', 'E1 create_group with a cantidad reto stores that first reto');
select is(
  (select row(r.quantity_unit, r.quantity_target, r.quantity_step)::text
     from public.group_retos r where r.group_id = tests.g('gc') and r.archived_at is null),
  row('times', 1.00::numeric, 1.00::numeric)::text,
  'E2 the cantidad reto keeps unit, daily target and step');

set local role authenticated;
select tests.login(6);
select tests.save('r2', public.add_group_reto(tests.g('gc'), tests.marca('Gym', 'barbell', 3, false)));
reset role;
select is(
  (select count(*)::int from public.group_retos r where r.group_id = tests.g('gc') and r.archived_at is null),
  2, 'E3 an admin can add a second live reto');

set local role authenticated;
select tests.login(6);
select public.add_group_reto(tests.g('gc'), tests.cantidad('Pasos', 'walk', 'steps', 8000, 1000));
select public.add_group_reto(tests.g('gc'), tests.cantidad('Agua', 'drop', 'ml', 2000, 250));
select public.add_group_reto(tests.g('gc'), tests.marca('Correr', 'run', 2, false));
select throws_ok(
  $$ select public.add_group_reto(tests.g('gc'), tests.marca('Sexto', 'target', 1, false)) $$,
  'P0001', 'reto_limit', 'E4 the 6th live reto raises reto_limit');

select tests.login(9);
select throws_ok(
  $$ select * from public.group_board(tests.g('gc')) $$,
  'P0001', 'group_not_found', 'E5 a non-member group_board is group_not_found');

reset role;
insert into public.group_invites (code, group_id, created_by, expires_at, max_uses)
values ('FLEXK7QM', tests.g('gc'), tests.u(6), now() + interval '7 days', 10);
-- user 7 joined yesterday in the group zone so a pre-join quantity can be dated before joined_on
insert into public.group_members (group_id, user_id, role, habit_id, joined_at, joined_on, counts_from)
values (tests.g('gc'), tests.u(7), 'member', tests.h(7, 10), now() - interval '1 day', tests.today() - 1,
        public.groups_counts_from(tests.today() - 1));
insert into public.group_member_retos (member_id, reto_id, habit_id, is_live)
select m.id, r.id, tests.h(7, 10), true
from public.group_members m
join public.group_retos r on r.group_id = m.group_id and r.kind = 'cantidad' and r.quantity_unit = 'times'
where m.group_id = tests.g('gc') and m.user_id = tests.u(7);
insert into public.quantity_entries (id, user_id, habit_id, local_date, amount) values
  ('f4200000-0000-0000-0000-000000000001', tests.u(7), tests.h(7, 10), tests.today(), 1),
  ('f4200000-0000-0000-0000-000000000002', tests.u(7), tests.h(7, 10), tests.today() - 2, 1);

set local role authenticated;
select tests.login(6);
select is(
  (select b.done from public.group_board(tests.g('gc')) b
    where b.user_id = tests.u(7) and b.kind = 'cantidad' and b.target = 1),
  1::numeric, 'E6 a member sees another member''s cantidad total for today');
select is(
  (select count(*)::int from public.group_board(tests.g('gc')) b
    where b.user_id = tests.u(7) and b.kind = 'marca'),
  0, 'E6b an unlinked member is absent from that reto''s board rows');
select is(
  (select count(*)::int from public.group_wall(tests.g('gc')) w
    where w.user_id = tests.u(7) and w.local_date = tests.today() - 2),
  0, 'E7 a member does not see a cantidad total dated before that member''s joined_on');
select is(
  (select count(*)::int from public.group_wall(tests.g('gc')) w
    where w.user_id = tests.u(7) and w.photo_path is not null),
  0, 'E8 the cantidad wall has no photo_path');
select ok(
  (select bool_and(w.photo_path is null) from public.group_wall(tests.g('gc')) w where w.kind = 'cantidad'),
  'E9 every cantidad wall row leaves photo_path null');

reset role;
insert into public.group_invites (code, group_id, created_by, expires_at, max_uses)
values ('HJKMNPQR', tests.g('gc'), tests.u(6), now() + interval '7 days', 10);
set local role authenticated;
select tests.login(8);
select throws_ok(
  format($$ select public.join_group('HJKMNPQR', %L::jsonb) $$,
         jsonb_build_array(jsonb_build_object('reto_id', tests.live_reto(tests.g('gc')), 'habit_id', tests.h(8, 10)))::text),
  'P0001', 'habit_not_eligible', 'E10 join_group with a missing reto link raises habit_not_eligible');

select tests.login(6);
select throws_ok(
  format($$ select public.set_group_reto(%L, %L::jsonb) $$,
         tests.live_reto(tests.g('gc')), tests.marca('Flexiones', 'target', 3, false)::text),
  'P0001', 'reto_kind_locked', 'E11 set_group_reto refuses a kind change');
select throws_ok(
  $$ select public.archive_group_reto(tests.live_reto(tests.g('g2'))) $$,
  'P0001', 'group_not_found', 'E12 archive_group_reto of another group is group_not_found');
select tests.login(2);
select throws_ok(
  $$ select public.archive_group_reto(tests.live_reto(tests.g('g2'))) $$,
  'P0001', 'last_reto', 'E13 archiving the last live reto raises last_reto');

reset role;
select is(
  (select count(*)::int from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and t.tgname in ('groups_sync_reto_from_commitment', 'group_members_sync_reto_link')),
  0, 'E14 Task 3 drops the temporary Task 2 sync triggers');
select ok(
  has_function_privilege('authenticated', 'public.create_group(text,text,text,text,jsonb,uuid)', 'execute')
  and not has_function_privilege('anon', 'public.create_group(text,text,text,text,jsonb,uuid)', 'execute'),
  'E15 the new create_group is executable by authenticated only');
select ok(
  has_function_privilege('authenticated', 'public.join_group(text,jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.join_group(text,jsonb)', 'execute'),
  'E16 the new join_group is executable by authenticated only');

-- live unique conflict: user 6 links the marca reto, then reuses that habit on another reto
set local role authenticated;
select tests.login(6);
select public.link_group_reto(tests.g('r2'), tests.h(6, 11));
select throws_ok(
  format($$ select public.link_group_reto(%L, %L) $$,
         (select r.id from public.group_detail(tests.g('gc')) d,
                 jsonb_to_recordset(d.retos) as r(id uuid, name text)
          where r.name = 'Correr'),
         tests.h(6, 11)),
  'P0001', 'habit_in_group', 'E17 link_group_reto maps a live habit unique conflict to habit_in_group');

-- cantidad wall keeps the target that applied on each local_date
reset role;
insert into public.habits (id, user_id, name, icon, frequency_type, visibility, log_type, quantity_unit, quantity_target, quantity_step)
values (tests.h(6, 12), tests.u(6), 'Wall Q', 'target', 'daily', 'friends', 'quantity', 'times', 2, 1);
set local role authenticated;
select tests.login(6);
select tests.save('gw', public.create_group('Wall crew', 'target', 'salvia', null, tests.cantidad('Flexiones', 'target', 'times', 1, 1), tests.h(6, 12)));
reset role;
update public.group_members
   set joined_on = tests.today() - 5, counts_from = public.groups_counts_from(tests.today() - 5)
 where group_id = tests.g('gw') and user_id = tests.u(6);
insert into public.quantity_entries (id, user_id, habit_id, local_date, amount) values
  ('f4200000-0000-0000-0000-000000000011', tests.u(6), tests.h(6, 12), tests.today() - 3, 1);
set local role authenticated;
select tests.login(6);
select public.set_group_reto(
  tests.live_reto(tests.g('gw')),
  tests.cantidad('Flexiones', 'target', 'times', 2, 1));
select is(
  (select count(*)::int from public.group_wall(tests.g('gw')) w
    where w.user_id = tests.u(6) and w.local_date = tests.today() - 3 and w.kind = 'cantidad'),
  1, 'E18 a pending cantidad raise that is not yet effective still shows a day that met the old target');
reset role;
update public.group_retos
   set next_effective_from = tests.today() - 1
 where id = tests.live_reto(tests.g('gw'));
insert into public.quantity_entries (id, user_id, habit_id, local_date, amount) values
  ('f4200000-0000-0000-0000-000000000012', tests.u(6), tests.h(6, 12), tests.today(), 1);
set local role authenticated;
select tests.login(6);
select is(
  (select count(*)::int from public.group_wall(tests.g('gw')) w
    where w.user_id = tests.u(6) and w.local_date = tests.today() - 3 and w.kind = 'cantidad'),
  1, 'E19 after the raise is effective an earlier day is still judged against the old target');
select is(
  (select count(*)::int from public.group_wall(tests.g('gw')) w
    where w.user_id = tests.u(6) and w.local_date = tests.today() and w.kind = 'cantidad'),
  0, 'E20 after the raise is effective a later day is judged against the new target');

-- apply pending: old target must survive after next_* are copied and cleared
reset role;
update public.group_members
   set joined_on = tests.wk() - 7, counts_from = public.groups_counts_from(tests.wk() - 7)
 where group_id = tests.g('gw') and user_id = tests.u(6);
update public.group_retos
   set next_effective_from = tests.wk()
 where id = tests.live_reto(tests.g('gw'));
insert into public.quantity_entries (id, user_id, habit_id, local_date, amount) values
  ('f4200000-0000-0000-0000-000000000013', tests.u(6), tests.h(6, 12), tests.wk() - 2, 1);
insert into public.group_weeks (group_id, week_start, closed_at, commitment_name, target_per_week, requires_photo, members_counted, members_complied)
values (tests.g('gw'), tests.wk() - 7, now(), 'Flexiones', 7, false, 1, 0);
select public.groups_apply_pending(tests.g('gw'), now());
set local role authenticated;
select tests.login(6);
select is(
  (select count(*)::int from public.group_wall(tests.g('gw')) w
    where w.user_id = tests.u(6) and w.local_date = tests.wk() - 2 and w.kind = 'cantidad'),
  1, 'E21 after apply_pending an earlier day that met the old target still appears on the wall');
select is(
  (select count(*)::int from public.group_wall(tests.g('gw')) w
    where w.user_id = tests.u(6) and w.local_date = tests.today() and w.kind = 'cantidad'),
  0, 'E22 after apply_pending a later day that only met the old target stays off the wall');

-- archive of the second reto while the first is already scheduled to archive
reset role;
insert into public.habits (id, user_id, name, icon, frequency_type, visibility)
values (tests.h(6, 20), tests.u(6), 'Arch A', 'barbell', 'daily', 'friends'),
       (tests.h(6, 21), tests.u(6), 'Arch B', 'book', 'daily', 'friends');
set local role authenticated;
select tests.login(6);
select tests.save('ga', public.create_group('Arch crew', 'target', 'salvia', null, tests.marca('Uno', 'barbell', 3, false), tests.h(6, 20)));
select tests.save('ra2', public.add_group_reto(tests.g('ga'), tests.marca('Dos', 'book', 3, false)));
select public.archive_group_reto(tests.live_reto(tests.g('ga')));
select throws_ok(
  $$ select public.archive_group_reto(tests.g('ra2')) $$,
  'P0001', 'last_reto', 'E23 archiving the second reto while the first is already scheduled raises last_reto');
reset role;
select is(
  (select count(*)::int from public.group_retos r
    where r.group_id = tests.g('ga') and r.archived_at is null),
  1, 'E24 the last remaining reto stays unscheduled after last_reto');

select * from finish();
rollback;
