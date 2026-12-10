begin;
-- supabase/seed.sql loads local test users; these tests build their own fixtures inside
-- this transaction, so clear the seed first (rolled back at the end).
truncate public.profiles cascade;
delete from auth.users where email like '%@example.com';
create extension if not exists pgtap with schema extensions;
select plan(26);

-- Fixtures:
--   01 sender     friend of 02 and 04
--   02 receiver   UTC+14: Gimnasio (friends, pending), Diario (private, pending), Leer (friends, done today)
--   03 stranger   no friendship
--   04 receiver   only a private habit pending, social pushes off
insert into auth.users (id) values
  ('d1000000-0000-0000-0000-000000000001'),
  ('d1000000-0000-0000-0000-000000000002'),
  ('d1000000-0000-0000-0000-000000000003'),
  ('d1000000-0000-0000-0000-000000000004');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('d1000000-0000-0000-0000-000000000001', 'nudge_snd', 'Sol', 'Snd', '1990-01-01', now(), 'America/Santiago'),
  ('d1000000-0000-0000-0000-000000000002', 'nudge_rcv', 'Rita', 'Rcv', '1990-01-01', now(), 'Pacific/Kiritimati'),
  ('d1000000-0000-0000-0000-000000000003', 'nudge_str', 'Tomi', 'Str', '1990-01-01', now(), 'America/Santiago'),
  ('d1000000-0000-0000-0000-000000000004', 'nudge_prv', 'Pía', 'Prv', '1990-01-01', now(), 'America/Santiago');
update public.profiles set notify_social = false where id = 'd1000000-0000-0000-0000-000000000004';
insert into public.friendships (requester_id, addressee_id, status) values
  ('d1000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000002', 'accepted'),
  ('d1000000-0000-0000-0000-000000000004', 'd1000000-0000-0000-0000-000000000001', 'accepted');
insert into public.habits (id, user_id, name, icon, frequency_type, requires_photo, visibility, created_at) values
  ('d2000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000002', 'Diario', 'moon', 'daily', false, 'private', now() - interval '3 days'),
  ('d2000000-0000-0000-0000-000000000002', 'd1000000-0000-0000-0000-000000000002', 'Leer', 'book', 'daily', false, 'friends', now() - interval '2 days'),
  ('d2000000-0000-0000-0000-000000000003', 'd1000000-0000-0000-0000-000000000002', 'Gimnasio', 'barbell', 'daily', false, 'friends', now() - interval '1 day'),
  ('d2000000-0000-0000-0000-000000000004', 'd1000000-0000-0000-0000-000000000004', 'Secreto', 'moon', 'daily', false, 'private', now());
insert into public.checkins (habit_id, user_id, local_date) values
  ('d2000000-0000-0000-0000-000000000002', 'd1000000-0000-0000-0000-000000000002', (now() at time zone 'Pacific/Kiritimati')::date);

-- ============================================================ structure
select has_table('public', 'nudges', 'nudges exists');
select col_is_pk('public', 'nudges', array['sender_id', 'receiver_id', 'local_date'], 'one nudge per sender, receiver and receiver-local day');
select ok((select relrowsecurity from pg_class where oid = 'public.nudges'::regclass), 'nudges enforce RLS');
select ok(not has_table_privilege('authenticated', 'public.nudges', 'INSERT'), 'clients cannot write nudges directly (send_nudge only)');
select ok(not has_function_privilege('anon', 'public.send_nudge(uuid)', 'EXECUTE'), 'anon cannot nudge');
select ok(not has_function_privilege('anon', 'public.nudge_state(uuid)', 'EXECUTE'), 'anon cannot read nudge state');

set local role anon;
select throws_ok($$ select * from public.nudges $$, '42501', null, 'anon cannot read nudges');
reset role;

-- ============================================================ sender
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select is(public.nudge_state('d1000000-0000-0000-0000-000000000002'), 'available', 'a friend with a visible habit pending can be nudged');
select is(public.send_nudge('d1000000-0000-0000-0000-000000000002'), 'Gimnasio',
  'the nudge names a pending habit the sender can see (not the private one, not the one done today)');
select throws_ok($$ select public.send_nudge('d1000000-0000-0000-0000-000000000002') $$, 'P0001', 'already_nudged',
  'one nudge per receiver-local day');
select is(public.nudge_state('d1000000-0000-0000-0000-000000000002'), 'sent', 'then the state says it was sent');
select is((select local_date from public.nudges), (now() at time zone 'Pacific/Kiritimati')::date, 'the day is the receiver''s local day');
select is(public.nudge_state('d1000000-0000-0000-0000-000000000004'), 'none', 'only a private habit pending: nothing to nudge about');
select throws_ok($$ select public.send_nudge('d1000000-0000-0000-0000-000000000004') $$, 'P0001', 'nothing_pending',
  'and the server refuses it');
select throws_ok($$ select public.send_nudge('d1000000-0000-0000-0000-000000000003') $$, 'P0001', 'not_friends', 'never a stranger');
select throws_ok($$ select public.send_nudge('d1000000-0000-0000-0000-000000000001') $$, 'P0001', 'not_friends', 'never yourself');
reset role;
select is((select payload->>'habit_name' from public.notifications where type = 'nudge' and user_id = 'd1000000-0000-0000-0000-000000000002'),
  'Gimnasio', 'the receiver gets a nudge notification naming the habit');
select is((select payload->>'from_name' from public.notifications where type = 'nudge'), 'Sol Snd', 'from the sender');
select ok((select pushed_at is null from public.notifications where type = 'nudge'), 'waiting to be pushed');
select is((select count(*)::int from public.notifications where type = 'nudge'), 1, 'exactly one');

-- ============================================================ who reads nudges
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d1000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.nudges), 1, 'the receiver sees the nudge they got');
select set_config('request.jwt.claims', '{"sub":"d1000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select is((select count(*)::int from public.nudges), 0, 'a stranger sees none');
select is(public.nudge_state('d1000000-0000-0000-0000-000000000002'), 'none', 'and has nothing to nudge');
reset role;

-- social pushes off: stored as already pushed
insert into public.habits (user_id, name, icon, frequency_type, requires_photo, visibility)
  values ('d1000000-0000-0000-0000-000000000004', 'Correr', 'sneaker', 'daily', false, 'friends');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select public.send_nudge('d1000000-0000-0000-0000-000000000004');
reset role;
select ok((select pushed_at is not null from public.notifications where type = 'nudge' and user_id = 'd1000000-0000-0000-0000-000000000004'),
  'social pushes off: in-app only');

-- 05: friend, banned, social pushes on; their Hoy order puts Meditar (newer) before Agua (older)
insert into auth.users (id, banned_until) values ('d1000000-0000-0000-0000-000000000005', now() + interval '1 day');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('d1000000-0000-0000-0000-000000000005', 'nudge_ban', 'Beto', 'Ban', '1990-01-01', now(), 'America/Santiago');
insert into public.friendships (requester_id, addressee_id, status) values
  ('d1000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000005', 'accepted');
insert into public.habits (user_id, name, icon, frequency_type, requires_photo, visibility, created_at, position) values
  ('d1000000-0000-0000-0000-000000000005', 'Agua', 'drop', 'daily', false, 'friends', now() - interval '2 days', 1),
  ('d1000000-0000-0000-0000-000000000005', 'Meditar', 'moon', 'daily', false, 'friends', now(), 0);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"d1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select is(public.send_nudge('d1000000-0000-0000-0000-000000000005'), 'Meditar', 'the nudge names the first pending habit in the friend''s own order');
reset role;
select ok((select pushed_at is not null from public.notifications where type = 'nudge' and user_id = 'd1000000-0000-0000-0000-000000000005'),
  'a banned receiver is never pushed (stored in-app only)');

select * from finish();
rollback;
