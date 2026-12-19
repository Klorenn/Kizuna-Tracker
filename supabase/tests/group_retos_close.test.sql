begin;
-- Group retos week close (Task 4): several retos, cantidad days, streak vs fine, snapshots,
-- pending habit lifts, period_closed on linked habits, and group_reto_added. Own fixtures.
-- Everything is rolled back.
create extension if not exists pgtap with schema extensions;
select plan(33);

create schema tests;
create function tests.u(n int) returns uuid language sql immutable as $f$
  select ('e4400000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $f$;
create function tests.h(u int, k int) returns uuid language sql immutable as $f$
  select ('b4400000-0000-0000-' || lpad(u::text, 4, '0') || '-' || lpad(k::text, 12, '0'))::uuid $f$;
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
create function tests.q(u int, k int) returns uuid language sql immutable as $f$
  select ('f4400000-0000-0000-' || lpad(u::text, 4, '0') || '-' || lpad(k::text, 12, '0'))::uuid $f$;
create function tests.reto_named(gid uuid, p_name text) returns uuid language sql stable security definer as $f$
  select r.id from public.group_retos r
  where r.group_id = gid and r.name = p_name and (r.archived_at is null or r.archived_at > now())
  order by r.sort_order, r.created_at, r.id limit 1 $f$;
create function tests.links_one(p_code text, habit uuid) returns jsonb language plpgsql stable security definer as $f$
declare gid uuid;
begin
  select i.group_id into gid from public.group_invites i where i.code = public.groups_normalize_code(p_code);
  return jsonb_build_array(jsonb_build_object('reto_id', tests.live_reto(gid), 'habit_id', habit));
end $f$;
grant usage on schema tests to authenticated, anon, service_role;
grant execute on all functions in schema tests to authenticated, anon, service_role;
grant select on tests.ctx to authenticated, anon;

-- week under test: Monday 2026-12-07 .. Sunday 2026-12-13. Close after that Sunday.
-- members are backdated so counts_from is that Monday.

-- ===================================================== A. snapshot tables
select has_table('public', 'group_week_retos', 'A1 closed weeks snapshot each live reto');
select has_table('public', 'group_week_reto_results', 'A2 closed weeks store per-member per-reto results');

-- ===================================================== fixtures
insert into auth.users (id) select tests.u(g) from generate_series(1, 16) g;
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone)
select tests.u(g), 'g44_' || lpad(g::text, 3, '0'), 'U' || g, 'Test', '1990-01-01', now(), 'America/Santiago'
from generate_series(1, 16) g;
insert into public.habits (id, user_id, name, icon, frequency_type, visibility)
select tests.h(u, 1), tests.u(u), 'M' || u, 'barbell', 'daily', 'friends'
from generate_series(1, 16) u;
insert into public.habits (id, user_id, name, icon, frequency_type, visibility, requires_photo)
select tests.h(u, 2), tests.u(u), 'P' || u, 'camera', 'daily', 'friends', true
from generate_series(1, 16) u;
insert into public.habits (id, user_id, name, icon, frequency_type, visibility, log_type, quantity_unit, quantity_target, quantity_step)
select tests.h(u, 3), tests.u(u), 'Q' || u, 'target', 'daily', 'friends', 'quantity', 'times', 4, 1
from generate_series(1, 16) u;
insert into public.habits (id, user_id, name, icon, frequency_type, visibility, log_type, quantity_unit, quantity_target, quantity_step)
select tests.h(u, 4), tests.u(u), 'R' || u, 'target', 'daily', 'friends', 'quantity', 'times', 1, 1
from generate_series(1, 16) u;

-- cantidad group: habit target 4, reto target 1. Hitting 1 counts for the reto even without a habit check-in.
set local role authenticated;
select tests.login(1);
select tests.save('gq', public.create_group('Flex week', 'target', 'salvia', null, tests.cantidad('Flexiones', 'target', 'times', 1, 1), tests.h(1, 3)));
reset role;
insert into public.group_invites (code, group_id, created_by, expires_at, max_uses)
values ('CLSEA234', tests.g('gq'), tests.u(1), now() + interval '7 days', 10);
set local role authenticated;
select tests.login(2);
select public.join_group('CLSEA234', tests.links_one('CLSEA234', tests.h(2, 3)));
select tests.login(3);
select public.join_group('CLSEA234', tests.links_one('CLSEA234', tests.h(3, 3)));
reset role;
update public.groups set created_at = timestamptz '2026-12-01 10:00 America/Santiago' where id = tests.g('gq');
update public.group_retos set created_at = timestamptz '2026-12-01 10:00 America/Santiago' where group_id = tests.g('gq');
update public.group_members
   set joined_at = timestamptz '2026-12-01 10:00 America/Santiago', joined_on = date '2026-12-01', counts_from = date '2026-12-07'
 where group_id = tests.g('gq');
-- user 1 hits all 7 days at the reto target; user 2 hits 6 of 7; user 3 hits all 7
insert into public.quantity_entries (id, user_id, habit_id, local_date, amount)
select tests.q(1, i), tests.u(1), tests.h(1, 3), date '2026-12-07' + i, 1 from generate_series(0, 6) i;
insert into public.quantity_entries (id, user_id, habit_id, local_date, amount)
select tests.q(2, i), tests.u(2), tests.h(2, 3), date '2026-12-07' + i, 1 from generate_series(0, 5) i;
insert into public.quantity_entries (id, user_id, habit_id, local_date, amount)
select tests.q(3, i), tests.u(3), tests.h(3, 3), date '2026-12-07' + i, 1 from generate_series(0, 6) i;

select public.groups_close_week(tests.g('gq'), date '2026-12-07', timestamptz '2026-12-14 12:00 America/Santiago');

select is((select complied from public.group_week_results where group_id = tests.g('gq') and user_id = tests.u(2)),
  false, 'B1 a cantidad member who hits the daily target on 6 of 7 counted days did not comply');
select is((select complied from public.group_week_results where group_id = tests.g('gq') and user_id = tests.u(3)),
  true, 'B2 the same member hitting all 7 counted days complied');
select is((select members_complied from public.group_weeks where group_id = tests.g('gq') and week_start = date '2026-12-07'),
  2, 'B3 the cantidad week counts the two members who hit every day');
select is((select count(*)::int from public.group_week_retos w where w.group_id = tests.g('gq') and w.week_start = date '2026-12-07'),
  1, 'B4 close snapshots the live cantidad reto');
select is((select row(kind, quantity_unit, quantity_target::int)::text from public.group_week_retos
            where group_id = tests.g('gq') and week_start = date '2026-12-07'),
  row('cantidad', 'times', 1)::text, 'B5 the snapshot keeps kind, unit and daily target');

-- ===================================================== C. two retos, fine, unlinked
set local role authenticated;
select tests.login(4);
select tests.save('gt', public.create_group('Dos retos', 'barbell', 'salvia', null, tests.marca('Gym', 'barbell', 2, false), tests.h(4, 1)));
select tests.save('rt2', public.add_group_reto(tests.g('gt'), tests.cantidad('Flexiones', 'target', 'times', 1, 1)));
reset role;
insert into public.group_invites (code, group_id, created_by, expires_at, max_uses)
values ('CLSEB234', tests.g('gt'), tests.u(4), now() + interval '7 days', 10);
set local role authenticated;
select tests.login(5);
select public.join_group('CLSEB234', jsonb_build_array(
  jsonb_build_object('reto_id', tests.live_reto(tests.g('gt')), 'habit_id', tests.h(5, 1)),
  jsonb_build_object('reto_id', tests.g('rt2'), 'habit_id', tests.h(5, 4))));
select tests.login(6);
select public.join_group('CLSEB234', jsonb_build_array(
  jsonb_build_object('reto_id', tests.live_reto(tests.g('gt')), 'habit_id', tests.h(6, 1)),
  jsonb_build_object('reto_id', tests.g('rt2'), 'habit_id', tests.h(6, 4))));
select tests.login(7);
select public.join_group('CLSEB234', jsonb_build_array(
  jsonb_build_object('reto_id', tests.live_reto(tests.g('gt')), 'habit_id', tests.h(7, 1)),
  jsonb_build_object('reto_id', tests.g('rt2'), 'habit_id', tests.h(7, 4))));
select tests.login(4);
select public.link_group_reto(tests.g('rt2'), tests.h(4, 4));
reset role;
-- users 6 and 7 stay unlinked on the second reto
update public.group_member_retos l
   set habit_id = null
  from public.group_members m
 where l.member_id = m.id and m.group_id = tests.g('gt') and m.user_id in (tests.u(6), tests.u(7))
   and l.reto_id = tests.g('rt2');
update public.groups set created_at = timestamptz '2026-12-01 10:00 America/Santiago' where id = tests.g('gt');
update public.group_retos set created_at = timestamptz '2026-12-01 10:00 America/Santiago' where group_id = tests.g('gt');
update public.group_members
   set joined_at = timestamptz '2026-12-01 10:00 America/Santiago', joined_on = date '2026-12-01', counts_from = date '2026-12-07'
 where group_id = tests.g('gt');
-- everyone hits the marca target of 2. user 4 also hits cantidad all 7 days. user 5 misses cantidad.
insert into public.checkins (habit_id, user_id, local_date)
select tests.h(u, 1), tests.u(u), d::date
from unnest(array[4, 5, 6, 7]) u, unnest(array['2026-12-07', '2026-12-08']) d;
insert into public.quantity_entries (id, user_id, habit_id, local_date, amount)
select tests.q(4, i), tests.u(4), tests.h(4, 4), date '2026-12-07' + i, 1 from generate_series(0, 6) i;
insert into public.quantity_entries (id, user_id, habit_id, local_date, amount)
select tests.q(5, i), tests.u(5), tests.h(5, 4), date '2026-12-07' + i, 1 from generate_series(0, 5) i;
insert into public.group_fines (id, group_id, amount, purpose, proposed_by, proposed_at, expires_at, eligible_count, status, starts_on, decided_at)
values ('d4400000-0000-0000-0000-0000000000f1', tests.g('gt'), 500, 'Semana', tests.u(4),
        timestamptz '2026-11-20 10:00 America/Santiago', timestamptz '2026-11-27 10:00 America/Santiago',
        4, 'active', date '2026-12-07', timestamptz '2026-11-21 10:00 America/Santiago');
insert into public.group_fine_members (group_id, fine_id, user_id, bound_from) values
  (tests.g('gt'), 'd4400000-0000-0000-0000-0000000000f1', tests.u(4), date '2026-12-07'),
  (tests.g('gt'), 'd4400000-0000-0000-0000-0000000000f1', tests.u(5), date '2026-12-07'),
  (tests.g('gt'), 'd4400000-0000-0000-0000-0000000000f1', tests.u(6), date '2026-12-07');
-- user 7 is unbound

select is((select count(*)::int from public.notifications
            where type = 'group_reto_added' and payload ->> 'group_id' = tests.g('gt')::text),
  1, 'C1 adding a reto notifies the members');
select is((select payload from public.notifications
            where type = 'group_reto_added' and user_id = tests.u(4) limit 1),
  jsonb_build_object('group_id', tests.g('gt'), 'reto_name', 'Flexiones', 'fine_applies', false),
  'C2 the notice carries group_id, reto_name and fine_applies');

select public.groups_close_week(tests.g('gt'), date '2026-12-07', timestamptz '2026-12-14 12:00 America/Santiago');

select is((select complied from public.group_week_results where group_id = tests.g('gt') and user_id = tests.u(5)),
  false, 'C3 two retos, one failed: the member did not comply');
select is((select count(*)::int from public.group_fund_debts where group_id = tests.g('gt') and debtor_id = tests.u(5)),
  1, 'C4 that bound member gets one fund debt');
select is((select count(*)::int from public.group_fund_debts where group_id = tests.g('gt') and week_start = date '2026-12-07' and debtor_id = tests.u(5)),
  1, 'C5 the debt is one row for that member and week');
select is((select complied from public.group_week_results where group_id = tests.g('gt') and user_id = tests.u(6)),
  true, 'C6 a bound member who never linked the second reto is still complied for the streak');
select is((select count(*)::int from public.group_fund_debts where group_id = tests.g('gt') and debtor_id = tests.u(6)),
  1, 'C7 that bound member still gets a debt');
select is((select complied from public.group_week_results where group_id = tests.g('gt') and user_id = tests.u(7)),
  true, 'C8 an unbound member who never linked the second reto is complied for the streak');
select is((select count(*)::int from public.group_fund_debts where group_id = tests.g('gt') and debtor_id = tests.u(7)),
  0, 'C9 that unbound member gets no debt');
select is((select members_complied from public.group_weeks where group_id = tests.g('gt') and week_start = date '2026-12-07'),
  3, 'C10 the streak counts the admin and the two members whose linked retos were done');
select is((select count(*)::int from public.group_week_retos where group_id = tests.g('gt') and week_start = date '2026-12-07'),
  2, 'C11 close snapshots both live retos');

-- idempotent
select public.groups_close_week(tests.g('gt'), date '2026-12-07', timestamptz '2026-12-14 13:00 America/Santiago');
select is((select count(*)::int from public.group_fund_debts where group_id = tests.g('gt')),
  2, 'C12 closing the week again creates no second debt');
select is((select count(*)::int from public.group_weeks where group_id = tests.g('gt') and week_start = date '2026-12-07'),
  1, 'C13 and keeps a single week row');

-- history / detail snapshots
set local role authenticated;
select tests.login(4);
select is((select jsonb_array_length(h.retos) from public.group_history(tests.g('gt')) h where h.week_start = date '2026-12-07'),
  2, 'C14 group_history returns the per-reto snapshots of the closed week');
select is((select jsonb_array_length(d.retos) from public.group_week_detail(tests.g('gt'), date '2026-12-07') d where d.user_id = tests.u(5)),
  2, 'C15 group_week_detail returns who complied each reto');
select is((select (e ->> 'complied')::boolean
             from public.group_week_detail(tests.g('gt'), date '2026-12-07') d,
                  jsonb_array_elements(d.retos) e
            where d.user_id = tests.u(5) and e ->> 'kind' = 'cantidad'),
  false, 'C16 the failed cantidad reto is visible on the closed week');
reset role;

-- ===================================================== D. one-reto marca still closes as before
set local role authenticated;
select tests.login(8);
select tests.save('gm', public.create_group('Marca sola', 'barbell', 'salvia', null, tests.marca('Gym', 'barbell', 2, false), tests.h(8, 1)));
reset role;
update public.groups set created_at = timestamptz '2026-12-01 10:00 America/Santiago' where id = tests.g('gm');
update public.group_retos set created_at = timestamptz '2026-12-01 10:00 America/Santiago' where group_id = tests.g('gm');
update public.group_members
   set joined_at = timestamptz '2026-12-01 10:00 America/Santiago', joined_on = date '2026-12-01', counts_from = date '2026-12-07'
 where group_id = tests.g('gm');
insert into public.checkins (habit_id, user_id, local_date) values
  (tests.h(8, 1), tests.u(8), date '2026-12-07'),
  (tests.h(8, 1), tests.u(8), date '2026-12-08');
select public.groups_close_week(tests.g('gm'), date '2026-12-07', timestamptz '2026-12-14 12:00 America/Santiago');
select is((select row(done, target, complied)::text from public.group_week_results
            where group_id = tests.g('gm') and user_id = tests.u(8)),
  row(2, 2, true)::text, 'D1 an existing one-reto marca group still closes as before');
select is((select row(commitment_name, target_per_week, requires_photo, members_counted, members_complied)::text
             from public.group_weeks where group_id = tests.g('gm') and week_start = date '2026-12-07'),
  row('Gym', 2, false, 1, 1)::text, 'D2 the week snapshot keeps the marca name, target and photo flag');

-- photo marca: counts only after another member votes O; missing photo does not
set local role authenticated;
select tests.login(9);
select tests.save('gp', public.create_group('Foto sola', 'camera', 'salvia', null, tests.marca('Foto', 'camera', 1, true), tests.h(9, 2)));
reset role;
insert into public.group_invites (code, group_id, created_by, expires_at, max_uses)
values ('CLSEP234', tests.g('gp'), tests.u(9), now() + interval '7 days', 10);
set local role authenticated;
select tests.login(12);
select public.join_group('CLSEP234', tests.links_one('CLSEP234', tests.h(12, 2)));
reset role;
update public.groups set created_at = timestamptz '2026-12-01 10:00 America/Santiago' where id = tests.g('gp');
update public.group_retos set created_at = timestamptz '2026-12-01 10:00 America/Santiago' where group_id = tests.g('gp');
update public.group_members
   set joined_at = timestamptz '2026-12-01 10:00 America/Santiago', joined_on = date '2026-12-01', counts_from = date '2026-12-07'
 where group_id = tests.g('gp');
insert into public.checkins (id, habit_id, user_id, local_date, photo_path) values
  ('c4400000-0000-0000-0000-000000000091', tests.h(9, 2), tests.u(9), date '2026-12-07',
   tests.u(9)::text || '/c4400000-0000-0000-0000-000000000091.jpg');
insert into public.checkins (habit_id, user_id, local_date) values
  (tests.h(9, 2), tests.u(9), date '2026-12-08');
insert into public.group_photo_votes (checkin_id, voter_id, vote) values
  ('c4400000-0000-0000-0000-000000000091', tests.u(12), 'o');
select public.groups_close_week(tests.g('gp'), date '2026-12-07', timestamptz '2026-12-14 12:00 America/Santiago');
select is((select row(done, complied)::text from public.group_week_results where group_id = tests.g('gp') and user_id = tests.u(9)),
  row(1, true)::text, 'D3 a photo-reto check-in counts when O votes reach approvals_needed');

-- join after Monday: not counted that week
set local role authenticated;
select tests.login(10);
select tests.save('gj', public.create_group('Tarde', 'barbell', 'salvia', null, tests.marca('Gym', 'barbell', 1, false), tests.h(10, 1)));
reset role;
insert into public.group_invites (code, group_id, created_by, expires_at, max_uses)
values ('CLSEC234', tests.g('gj'), tests.u(10), now() + interval '7 days', 10);
set local role authenticated;
select tests.login(11);
select public.join_group('CLSEC234', tests.links_one('CLSEC234', tests.h(11, 1)));
reset role;
update public.groups set created_at = timestamptz '2026-12-01 10:00 America/Santiago' where id = tests.g('gj');
update public.group_retos set created_at = timestamptz '2026-12-01 10:00 America/Santiago' where group_id = tests.g('gj');
update public.group_members
   set joined_at = timestamptz '2026-12-01 10:00 America/Santiago', joined_on = date '2026-12-01', counts_from = date '2026-12-07'
 where group_id = tests.g('gj') and user_id = tests.u(10);
update public.group_members
   set joined_at = timestamptz '2026-12-09 10:00 America/Santiago', joined_on = date '2026-12-09', counts_from = date '2026-12-14'
 where group_id = tests.g('gj') and user_id = tests.u(11);
insert into public.checkins (habit_id, user_id, local_date) values
  (tests.h(10, 1), tests.u(10), date '2026-12-07'),
  (tests.h(11, 1), tests.u(11), date '2026-12-09');
select public.groups_close_week(tests.g('gj'), date '2026-12-07', timestamptz '2026-12-14 12:00 America/Santiago');
select is((select count(*)::int from public.group_week_results where group_id = tests.g('gj') and user_id = tests.u(11)),
  0, 'D4 a member who joins after Monday is not counted that week');
select is((select members_counted from public.group_weeks where group_id = tests.g('gj') and week_start = date '2026-12-07'),
  1, 'D5 only the member who counted from that Monday is in the week');

-- ===================================================== E. pending apply lifts linked habits
set local role authenticated;
select tests.login(12);
select tests.save('ga', public.create_group('Sube meta', 'target', 'salvia', null, tests.cantidad('Flexiones', 'target', 'times', 1, 1), tests.h(12, 4)));
select public.set_group_reto(tests.live_reto(tests.g('ga')), tests.cantidad('Flexiones', 'target', 'times', 3, 1));
reset role;
insert into public.group_weeks (group_id, week_start, closed_at, commitment_name, target_per_week, requires_photo, members_counted, members_complied)
values (tests.g('ga'), date '2026-12-07', now(), 'Flexiones', 7, false, 1, 0);
update public.group_retos set next_effective_from = date '2026-12-14' where id = tests.live_reto(tests.g('ga'));
select public.groups_apply_pending(tests.g('ga'), timestamptz '2026-12-14 12:00 America/Santiago');
select is((select quantity_target from public.habits where id = tests.h(12, 4)),
  3::numeric, 'E1 applying a pending cantidad raise lifts a linked habit below the new target');

set local role authenticated;
select tests.login(13);
select tests.save('gf', public.create_group('Pide foto', 'camera', 'salvia', null, tests.marca('Gym', 'barbell', 2, false), tests.h(13, 1)));
select public.set_group_reto(tests.live_reto(tests.g('gf')), tests.marca('Gym', 'barbell', 2, true));
reset role;
insert into public.group_weeks (group_id, week_start, closed_at, commitment_name, target_per_week, requires_photo, members_counted, members_complied)
values (tests.g('gf'), date '2026-12-07', now(), 'Gym', 2, false, 1, 0);
update public.group_retos set next_effective_from = date '2026-12-14' where id = tests.live_reto(tests.g('gf'));
select public.groups_apply_pending(tests.g('gf'), timestamptz '2026-12-14 12:00 America/Santiago');
select is((select requires_photo from public.habits where id = tests.h(13, 1)),
  true, 'E2 applying a pending marca photo-on sets requires_photo on the linked habit');

-- ===================================================== F. period_closed covers every linked reto habit
reset role;
insert into public.group_weeks (group_id, week_start, closed_at, commitment_name, target_per_week, requires_photo, members_counted, members_complied)
values (tests.g('gt'), date '2026-11-30', now(), 'Gym', 2, false, 1, 1)
on conflict do nothing;
insert into public.checkins (habit_id, user_id, local_date) values
  (tests.h(5, 1), tests.u(5), date '2026-12-01');
insert into public.quantity_entries (id, user_id, habit_id, local_date, amount) values
  ('f4400000-0000-0000-0000-000000000051', tests.u(5), tests.h(5, 4), date '2026-12-01', 1);
-- close already wrote 2026-12-07 for gt; also mark 2026-11-30 closed above. Use the closed 12-07 week.
insert into public.checkins (habit_id, user_id, local_date) values
  (tests.h(5, 1), tests.u(5), date '2026-12-10');
insert into public.quantity_entries (id, user_id, habit_id, local_date, amount) values
  ('f4400000-0000-0000-0000-000000000052', tests.u(5), tests.h(5, 4), date '2026-12-10', 1);
set local role authenticated;
select tests.login(5);
select is(public.habit_date_period_closed(tests.h(5, 4), date '2026-12-10'), true,
  'F1 a second linked cantidad habit is closed inside a closed group week');
select throws_ok($$ delete from public.checkins where habit_id = tests.h(5, 1) and local_date = date '2026-12-10' $$,
  'P0001', 'period_closed', 'F2 deleting a check-in of a linked marca habit after close is refused');
reset role;
insert into public.quantity_entries (id, user_id, habit_id, local_date, amount) values
  ('f4400000-0000-0000-0000-000000000053', tests.u(5), tests.h(5, 4), (now() at time zone 'America/Santiago')::date, 1);
select public.groups_close_week(tests.g('gt'), date_trunc('week', now() at time zone 'America/Santiago')::date, now());
set local role authenticated;
select tests.login(5);
select throws_ok($$ select public.remove_quantity_entry('f4400000-0000-0000-0000-000000000053') $$,
  'P0001', 'period_closed', 'F3 deleting a quantity entry of a linked habit after close is refused');
reset role;

select * from finish();
rollback;
