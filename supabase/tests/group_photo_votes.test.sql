begin;
-- Group photo O/X votes (Task 12): table, vote RPC, board/wall/close counting.
-- Own fixtures. Everything is rolled back.
create extension if not exists pgtap with schema extensions;
select plan(56);

create schema tests;
create function tests.u(n int) returns uuid language sql immutable as $f$
  select ('e5200000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $f$;
create function tests.h(u int, k int) returns uuid language sql immutable as $f$
  select ('b5200000-0000-0000-' || lpad(u::text, 4, '0') || '-' || lpad(k::text, 12, '0'))::uuid $f$;
create function tests.c(u int, k int) returns uuid language sql immutable as $f$
  select ('c5200000-0000-0000-' || lpad(u::text, 4, '0') || '-' || lpad(k::text, 12, '0'))::uuid $f$;
create function tests.p(u int, k int) returns text language sql immutable as $f$
  select tests.u(u)::text || '/' || tests.c(u, k)::text || '.jpg' $f$;
create function tests.today() returns date language sql stable as $f$
  select (now() at time zone 'America/Santiago')::date $f$;
create function tests.wk() returns date language sql stable as $f$
  select date_trunc('week', now() at time zone 'America/Santiago')::date $f$;
create function tests.login(n int) returns void language sql as $f$
  select set_config('request.jwt.claims', json_build_object('sub', tests.u(n), 'role', 'authenticated')::text, true) $f$;
create table tests.ctx (k text primary key, v uuid);
create function tests.save(key text, val uuid) returns uuid language plpgsql security definer as $f$
begin insert into tests.ctx (k, v) values (key, val) on conflict (k) do update set v = excluded.v; return val; end $f$;
create function tests.g(k text) returns uuid language sql stable security definer as $f$
  select v from tests.ctx where ctx.k = $1 $f$;
create function tests.marca(n text, i text, t int, p boolean, a int default 1) returns jsonb language sql immutable as $f$
  select jsonb_build_object('kind', 'marca', 'name', n, 'icon', i, 'targetPerWeek', t, 'requiresPhoto', p, 'approvalsNeeded', a) $f$;
create function tests.live_reto(gid uuid) returns uuid language sql stable security definer as $f$
  select r.id from public.group_retos r
  where r.group_id = gid and (r.archived_at is null or r.archived_at > now())
  order by r.sort_order, r.created_at, r.id limit 1 $f$;
create function tests.links_one(p_code text, p_habit uuid) returns jsonb language plpgsql stable security definer as $f$
declare gid uuid;
begin
  select i.group_id into gid from public.group_invites i where i.code = public.groups_normalize_code(p_code);
  return jsonb_build_array(jsonb_build_object('reto_id', tests.live_reto(gid), 'habit_id', p_habit));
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
select has_table('public', 'group_photo_votes', 'A1 group_photo_votes exists');
select has_column('public', 'group_photo_votes', 'checkin_id', 'A2 checkin_id');
select has_column('public', 'group_photo_votes', 'voter_id', 'A3 voter_id');
select has_column('public', 'group_photo_votes', 'vote', 'A4 vote');
select has_column('public', 'group_photo_votes', 'created_at', 'A5 created_at');
select col_is_pk('public', 'group_photo_votes', array['checkin_id', 'voter_id'], 'A6 one vote per member per photo');
select is((select relrowsecurity from pg_class where oid = to_regclass('public.group_photo_votes')),
  true, 'A7 group_photo_votes has row level security on');
select is((select count(*)::int from pg_policy p
  join pg_class c on c.oid = p.polrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname = 'group_photo_votes'), 0,
  'A8 group_photo_votes has no policy (RLS is a second wall behind the missing grants)');
select is((select count(*)::int from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC')
    and table_name = 'group_photo_votes'), 0,
  'A9 no client role holds any privilege on group_photo_votes');
select is((select bool_and(tests.denied(r, 'select 1 from public.group_photo_votes limit 1'))
  from unnest(array['authenticated', 'anon']) r),
  true, 'A10 authenticated and anon cannot SELECT group_photo_votes');
select is((select bool_and(tests.denied(r, $$insert into public.group_photo_votes (checkin_id, voter_id, vote) values ('c5200000-0000-0000-0001-000000000001', 'e5200000-0000-0000-0000-000000000001', 'o')$$))
  from unnest(array['authenticated', 'anon']) r),
  true, 'A11 authenticated and anon cannot INSERT group_photo_votes');
select has_function('public', 'vote_group_photo', array['uuid', 'uuid', 'text'], 'A12 vote_group_photo exists');
select ok(has_function_privilege('authenticated', 'public.vote_group_photo(uuid,uuid,text)', 'execute')
  and not has_function_privilege('anon', 'public.vote_group_photo(uuid,uuid,text)', 'execute')
  and not has_function_privilege('public', 'public.vote_group_photo(uuid,uuid,text)', 'execute'),
  'A13 vote_group_photo is executable by authenticated only');
select ok((select coalesce(p.proconfig @> array['search_path=""'], false) and p.prosecdef
  from pg_proc p where p.proname = 'vote_group_photo' and p.pronamespace = 'public'::regnamespace),
  'A14 vote_group_photo is SECURITY DEFINER with an empty search_path');
select has_column('public', 'group_retos', 'approvals_needed', 'A15 group_retos.approvals_needed stays');
select is((select count(*)::int from public.group_retos r
  where r.requires_photo and (r.approvals_needed is null or r.approvals_needed < 1 or r.approvals_needed > 10)),
  0, 'A16 live photo retos keep approvals_needed in 1-10');

-- ===================================================== fixtures
insert into auth.users (id) select tests.u(g) from generate_series(1, 8) g;
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone)
select tests.u(g), 'g52_' || lpad(g::text, 3, '0'), 'U' || g, 'Test', '1990-01-01', now(), 'America/Santiago'
from generate_series(1, 8) g;
insert into public.habits (id, user_id, name, icon, frequency_type, visibility, requires_photo)
select tests.h(u, 1), tests.u(u), 'P' || u, 'camera', 'daily', 'friends', true
from generate_series(1, 8) u;

set local role authenticated;
select tests.login(1);
select tests.save('gp', public.create_group('Fotos O X', 'camera', 'salvia', null, tests.marca('Foto', 'camera', 1, true, 1), tests.h(1, 1)));
reset role;
insert into public.group_invites (code, group_id, created_by, expires_at, max_uses)
values ('VQTEK7QM', tests.g('gp'), tests.u(1), now() + interval '7 days', 10);
set local role authenticated;
select tests.login(2);
select public.join_group('VQTEK7QM', tests.links_one('VQTEK7QM', tests.h(2, 1)));
select tests.login(3);
select public.join_group('VQTEK7QM', tests.links_one('VQTEK7QM', tests.h(3, 1)));
reset role;
update public.group_members
   set joined_on = tests.wk() - 7, counts_from = tests.wk(), joined_at = now() - interval '10 days'
 where group_id = tests.g('gp');
insert into public.checkins (id, habit_id, user_id, local_date, photo_path, created_at) values
  (tests.c(1, 1), tests.h(1, 1), tests.u(1), tests.today(), tests.p(1, 1), now() - interval '1 hour'),
  (tests.c(2, 1), tests.h(2, 1), tests.u(2), tests.today(), tests.p(2, 1), now() - interval '2 hours'),
  (tests.c(2, 2), tests.h(2, 1), tests.u(2), tests.today() - 2, tests.p(2, 2), now() - interval '25 hours');

-- ===================================================== B. board counting and vote rules
set local role authenticated;
select tests.login(2);
select is((select done::int from public.group_board(tests.g('gp')) b where b.user_id = tests.u(1)),
  0, 'B1 a photo with 0 O votes does not increment board done');
select tests.login(1);
select throws_ok(format($$ select public.vote_group_photo(%L, %L, 'o') $$, tests.g('gp'), tests.c(1, 1)),
  'P0001', 'cannot_vote_own', 'B3 the owner cannot vote their own photo');
select tests.login(2);
select lives_ok(format($$ select public.vote_group_photo(%L, %L, 'o') $$, tests.g('gp'), tests.c(1, 1)),
  'B4 another member can vote O');
select is((select done::int from public.group_board(tests.g('gp')) b where b.user_id = tests.u(1)),
  1, 'B5 one O with approvals_needed = 1 increments board done');
select lives_ok(format($$ select public.vote_group_photo(%L, %L, 'x') $$, tests.g('gp'), tests.c(1, 1)),
  'B6 a member may change their vote until the window closes');
select is((select done::int from public.group_board(tests.g('gp')) b where b.user_id = tests.u(1)),
  0, 'B7 changing that O to X drops board done again');
select lives_ok(format($$ select public.vote_group_photo(%L, %L, 'o') $$, tests.g('gp'), tests.c(1, 1)),
  'B8 the member can change back to O');
select tests.login(3);
select throws_ok(format($$ select public.vote_group_photo(%L, %L, 'o') $$, tests.g('gp'), tests.c(2, 2)),
  'P0001', 'vote_closed', 'B9 a vote after 24 hours is refused');
select tests.login(2);
select tests.login(4);
select throws_ok(format($$ select public.vote_group_photo(%L, %L, 'o') $$, tests.g('gp'), tests.c(1, 1)),
  'P0001', 'group_not_found', 'B10 a stranger cannot vote');
select tests.login(2);
select is((select row(w.o_count, w.x_count, w.my_vote, w.approvals_needed, w.photo_counts)::text
  from public.group_wall(tests.g('gp')) w where w.checkin_id = tests.c(1, 1)),
  row(1, 0, 'o', 1, true)::text, 'B11 the wall returns O/X counts, my vote, approvals and whether the photo counts');
select is((select array_agg(k order by k)::text from jsonb_object_keys((select to_jsonb(w) from public.group_wall(tests.g('gp')) w limit 1)) k),
  '{amount,approvals_needed,avatar_path,avatar_preset,checkin_id,created_at,display_name,kind,local_date,my_vote,o_count,photo_counts,photo_path,reto_id,unit,user_id,username,x_count}',
  'B12 the wall returns only the listed fields');
select tests.login(1);
select is((select w.my_vote from public.group_wall(tests.g('gp')) w where w.checkin_id = tests.c(1, 1)),
  null, 'B13 the owner sees the counts and has no vote of their own');

-- ===================================================== C. remaining O cannot reach the minimum
reset role;
set local role authenticated;
select tests.login(5);
select tests.save('gh', public.create_group('Tres O', 'camera', 'salvia', null, tests.marca('Foto', 'camera', 1, true, 3), tests.h(5, 1)));
reset role;
insert into public.group_invites (code, group_id, created_by, expires_at, max_uses)
values ('HARDK7QM', tests.g('gh'), tests.u(5), now() + interval '7 days', 10);
set local role authenticated;
select tests.login(6);
select public.join_group('HARDK7QM', tests.links_one('HARDK7QM', tests.h(6, 1)));
select tests.login(7);
select public.join_group('HARDK7QM', tests.links_one('HARDK7QM', tests.h(7, 1)));
reset role;
update public.group_members
   set joined_on = tests.wk() - 7, counts_from = tests.wk(), joined_at = now() - interval '10 days'
 where group_id = tests.g('gh');
insert into public.checkins (id, habit_id, user_id, local_date, photo_path, created_at) values
  (tests.c(5, 1), tests.h(5, 1), tests.u(5), tests.today(), tests.p(5, 1), now() - interval '30 minutes');
set local role authenticated;
select tests.login(6);
select is((select done::int from public.group_board(tests.g('gh')) b where b.user_id = tests.u(5)),
  0, 'C1 with only two other members, approvals_needed = 3 fails at once');
select is((select w.photo_counts from public.group_wall(tests.g('gh')) w where w.checkin_id = tests.c(5, 1)),
  false, 'C2 the wall marks that photo as not counting');

-- ===================================================== D. week close
reset role;
update public.groups set created_at = timestamptz '2026-12-01 10:00 America/Santiago' where id = tests.g('gp');
update public.group_retos set created_at = timestamptz '2026-12-01 10:00 America/Santiago' where group_id = tests.g('gp');
update public.group_members
   set joined_at = timestamptz '2026-12-01 10:00 America/Santiago', joined_on = date '2026-12-01', counts_from = date '2026-12-07'
 where group_id = tests.g('gp');
insert into public.checkins (id, habit_id, user_id, local_date, photo_path, created_at) values
  (tests.c(1, 3), tests.h(1, 1), tests.u(1), date '2026-12-07', tests.p(1, 3), timestamptz '2026-12-07 12:00 America/Santiago'),
  (tests.c(2, 3), tests.h(2, 1), tests.u(2), date '2026-12-07', tests.p(2, 3), timestamptz '2026-12-07 13:00 America/Santiago');
insert into public.group_photo_votes (checkin_id, voter_id, vote) values
  (tests.c(1, 3), tests.u(2), 'o');
select public.groups_close_week(tests.g('gp'), date '2026-12-07', timestamptz '2026-12-14 12:00 America/Santiago');
select is((select row(done, complied)::text from public.group_week_results
            where group_id = tests.g('gp') and week_start = date '2026-12-07' and user_id = tests.u(1)),
  row(1, true)::text, 'D1 week close counts a photo reto check-in only after O votes reach approvals_needed');
select is((select row(done, complied)::text from public.group_week_results
            where group_id = tests.g('gp') and week_start = date '2026-12-07' and user_id = tests.u(2)),
  row(0, false)::text, 'D2 a photo with 0 O votes does not count at week close');

-- ===================================================== E. admin reject does not hide a photo reto
reset role;
set local role authenticated;
select tests.login(1);
select lives_ok(format($$ select public.reject_group_checkin(%L, %L, 'Foto borrosa') $$, tests.g('gp'), tests.c(2, 1)),
  'E1 reject_group_checkin stays callable on a photo reto');
select is((select count(*)::int from public.group_wall(tests.g('gp')) w where w.checkin_id = tests.c(2, 1)),
  1, 'E2 after an admin reject the photo still appears on the wall');
select is((select done::int from public.group_board(tests.g('gp')) b where b.user_id = tests.u(2)),
  0, 'E3 board done stays 0 while the rejected photo has 0 O votes');
select tests.login(3);
select lives_ok(format($$ select public.vote_group_photo(%L, %L, 'o') $$, tests.g('gp'), tests.c(2, 1)),
  'E4 a fellow member can still vote O on a rejected photo');
select is((select done::int from public.group_board(tests.g('gp')) b where b.user_id = tests.u(2)),
  1, 'E5 board done follows O votes, not the admin reject');
select is((select w.photo_counts from public.group_wall(tests.g('gp')) w where w.checkin_id = tests.c(2, 1)),
  true, 'E6 the wall marks the rejected photo as counting once O votes reach the minimum');
select is(public.group_proof_readable(tests.p(2, 1)), true,
  'E7 a fellow member can still read a live group photo after an admin reject');
select tests.login(4);
select is(public.group_proof_readable(tests.p(2, 1)), false,
  'E8 a stranger still cannot read that group photo');

-- ===================================================== F. wall uses each check-in's local_date
reset role;
insert into auth.users (id) select tests.u(g) from generate_series(9, 11) g;
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone)
select tests.u(g), 'g52_' || lpad(g::text, 3, '0'), 'U' || g, 'Test', '1990-01-01', now(), 'America/Santiago'
from generate_series(9, 11) g;
insert into public.habits (id, user_id, name, icon, frequency_type, visibility, requires_photo)
select tests.h(u, 1), tests.u(u), 'P' || u, 'camera', 'daily', 'friends', true
from generate_series(9, 11) u;
set local role authenticated;
select tests.login(9);
select tests.save('gf', public.create_group('Cambio lunes', 'camera', 'salvia', null, tests.marca('Foto', 'camera', 1, true, 1), tests.h(9, 1)));
reset role;
insert into public.group_invites (code, group_id, created_by, expires_at, max_uses)
values ('PNDK7QMX', tests.g('gf'), tests.u(9), now() + interval '7 days', 10);
set local role authenticated;
select tests.login(10);
select public.join_group('PNDK7QMX', tests.links_one('PNDK7QMX', tests.h(10, 1)));
select tests.login(11);
select public.join_group('PNDK7QMX', tests.links_one('PNDK7QMX', tests.h(11, 1)));
reset role;
update public.group_members
   set joined_on = tests.wk() - 14, counts_from = tests.wk() - 7, joined_at = now() - interval '20 days'
 where group_id = tests.g('gf');
insert into public.checkins (id, habit_id, user_id, local_date, photo_path, created_at) values
  (tests.c(9, 1), tests.h(9, 1), tests.u(9), tests.wk() - 1, tests.p(9, 1), now() - interval '2 hours'),
  (tests.c(9, 2), tests.h(9, 1), tests.u(9), tests.today(), tests.p(9, 2), now() - interval '1 hour');
insert into public.group_photo_votes (checkin_id, voter_id, vote) values
  (tests.c(9, 1), tests.u(10), 'o'),
  (tests.c(9, 2), tests.u(10), 'o');
set local role authenticated;
select tests.login(9);
select public.set_group_reto(tests.live_reto(tests.g('gf')), tests.marca('Foto', 'camera', 1, true, 3));
select tests.login(10);
select is((select w.approvals_needed from public.group_wall(tests.g('gf')) w where w.checkin_id = tests.c(9, 1)),
  1, 'F1 a pending Monday approvals change does not change last week wall approvals_needed');
select is((select w.photo_counts from public.group_wall(tests.g('gf')) w where w.checkin_id = tests.c(9, 1)),
  true, 'F2 last week photo_counts still uses last week approvals while the Monday change is pending');
select is((select w.approvals_needed from public.group_wall(tests.g('gf')) w where w.checkin_id = tests.c(9, 2)),
  1, 'F3 this week still uses the live rule while next_effective_from is next Monday');
reset role;
update public.group_retos
   set next_effective_from = tests.today()
 where group_id = tests.g('gf');
set local role authenticated;
select tests.login(10);
select is((select w.approvals_needed from public.group_wall(tests.g('gf')) w where w.checkin_id = tests.c(9, 1)),
  1, 'F4 last week wall approvals_needed stays on last week rule once next_effective_from is today');
select is((select w.photo_counts from public.group_wall(tests.g('gf')) w where w.checkin_id = tests.c(9, 1)),
  true, 'F5 last week photo_counts stays true with 1 O against last week minimum 1');
select is((select w.approvals_needed from public.group_wall(tests.g('gf')) w where w.checkin_id = tests.c(9, 2)),
  3, 'F6 this week wall approvals_needed uses the new rule once next_effective_from is today');
select is((select w.photo_counts from public.group_wall(tests.g('gf')) w where w.checkin_id = tests.c(9, 2)),
  false, 'F7 this week photo_counts uses the new minimum once next_effective_from is today');
select is((select w.approvals_needed from public.group_wall(tests.g('gf')) w where w.checkin_id = tests.c(9, 1)),
  1, 'F8 last week and this week can disagree on the same wall');

-- ===================================================== G. after apply, last week keeps its rule
reset role;
update public.groups
   set created_at = now() - interval '20 days'
 where id = tests.g('gf');
update public.group_retos
   set created_at = now() - interval '20 days',
       next_effective_from = tests.wk()
 where group_id = tests.g('gf');
select public.groups_close_week(tests.g('gf'), tests.wk() - 7, now());
select public.groups_apply_pending(tests.g('gf'), now());
select is((select row(approvals_needed, next_effective_from, next_approvals_needed)::text
  from public.group_retos where group_id = tests.g('gf') and archived_at is null),
  row(3, null, null)::text, 'G1 apply copies the new approvals onto the live reto and clears pending');
set local role authenticated;
select tests.login(10);
select is((select w.approvals_needed from public.group_wall(tests.g('gf')) w where w.checkin_id = tests.c(9, 1)),
  1, 'G2 after apply last week wall approvals_needed still shows last week minimum');
select is((select w.photo_counts from public.group_wall(tests.g('gf')) w where w.checkin_id = tests.c(9, 1)),
  true, 'G3 after apply last week photo_counts still uses last week minimum');
select is((select w.approvals_needed from public.group_wall(tests.g('gf')) w where w.checkin_id = tests.c(9, 2)),
  3, 'G4 after apply this week wall approvals_needed shows the new minimum');
select is((select w.photo_counts from public.group_wall(tests.g('gf')) w where w.checkin_id = tests.c(9, 2)),
  false, 'G5 after apply this week photo_counts uses the new minimum');
select tests.login(11);
select lives_ok(format($$ select public.vote_group_photo(%L, %L, 'o') $$, tests.g('gf'), tests.c(9, 2)),
  'G6 after apply this week photo remains votable under the new photo rule');
select tests.login(10);
select is((select done::int from public.group_board(tests.g('gf')) b where b.user_id = tests.u(9)),
  0, 'G7 after apply this week board done uses the new minimum');
select is(public.group_proof_readable(tests.p(9, 1)), true,
  'G8 after apply a fellow member still reads last week photo');

select * from finish();
rollback;
