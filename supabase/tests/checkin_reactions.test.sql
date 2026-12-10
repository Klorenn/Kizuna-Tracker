begin;
-- supabase/seed.sql loads local test users; these tests build their own fixtures inside
-- this transaction, so clear the seed first (rolled back at the end).
truncate public.profiles cascade;
delete from auth.users where email like '%@example.com';
create extension if not exists pgtap with schema extensions;
select plan(35);

-- Fixtures:
--   01 owner   two check-ins: Leer (friends) and Diario (private)
--   02 friend  accepted friend of 01
--   03 stranger, no friendship with 01
--   04 friend  accepted friend of 01 who turned social pushes off (gets a check-in of their own)
insert into auth.users (id) values
  ('c1000000-0000-0000-0000-000000000001'),
  ('c1000000-0000-0000-0000-000000000002'),
  ('c1000000-0000-0000-0000-000000000003'),
  ('c1000000-0000-0000-0000-000000000004');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('c1000000-0000-0000-0000-000000000001', 'react_own', 'Olga', 'Own', '1990-01-01', now(), 'America/Santiago'),
  ('c1000000-0000-0000-0000-000000000002', 'react_fri', 'Fede', 'Fri', '1990-01-01', now(), 'America/Santiago'),
  ('c1000000-0000-0000-0000-000000000003', 'react_str', 'Sara', 'Str', '1990-01-01', now(), 'America/Santiago'),
  ('c1000000-0000-0000-0000-000000000004', 'react_off', 'Omar', 'Off', '1990-01-01', now(), 'America/Santiago');
insert into public.friendships (requester_id, addressee_id, status) values
  ('c1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002', 'accepted'),
  ('c1000000-0000-0000-0000-000000000004', 'c1000000-0000-0000-0000-000000000001', 'accepted');
insert into public.habits (id, user_id, name, icon, frequency_type, requires_photo, visibility) values
  ('c2000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'Leer', 'book', 'daily', false, 'friends'),
  ('c2000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000001', 'Diario', 'moon', 'daily', false, 'private'),
  ('c2000000-0000-0000-0000-000000000004', 'c1000000-0000-0000-0000-000000000004', 'Correr', 'sneaker', 'daily', false, 'friends');
insert into public.checkins (id, habit_id, user_id, local_date) values
  ('c3000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', current_date),
  ('c3000000-0000-0000-0000-000000000002', 'c2000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000001', current_date),
  ('c3000000-0000-0000-0000-000000000004', 'c2000000-0000-0000-0000-000000000004', 'c1000000-0000-0000-0000-000000000004', current_date);

-- ============================================================ structure
select has_table('public', 'checkin_reactions', 'checkin_reactions exists');
select col_is_pk('public', 'checkin_reactions', array['checkin_id', 'user_id'], 'one reaction per user per check-in');
select ok((select relrowsecurity from pg_class where oid = 'public.checkin_reactions'::regclass), 'reactions enforce RLS');
select has_trigger('public', 'checkin_reactions', 'checkin_reactions_forbid_deleted_actor', 'reactions refuse a deleted actor');
select has_column('public', 'profiles', 'notify_social', 'profiles.notify_social exists');
select col_default_is('public', 'profiles', 'notify_social', 'true', 'social pushes default to on');
select ok(has_column_privilege('authenticated', 'public.profiles', 'notify_social', 'UPDATE'), 'clients can flip notify_social');
select ok(not has_function_privilege('anon', 'public.react_to_checkin(uuid, text)', 'EXECUTE'), 'anon cannot react');

-- ============================================================ anon
set local role anon;
select throws_ok($$ select * from public.checkin_reactions $$, '42501', null, 'anon cannot read reactions');
reset role;

-- ============================================================ friend reacts
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select is(public.react_to_checkin('c3000000-0000-0000-0000-000000000001', '🔥'), '🔥', 'a friend reacts with 🔥');
select is(public.react_to_checkin('c3000000-0000-0000-0000-000000000001', '💪'), '💪', 'and changes it to 💪');
select is((select array_agg(emoji) from public.checkin_reactions where checkin_id = 'c3000000-0000-0000-0000-000000000001'),
  array['💪'], 'still one reaction, now 💪');
select throws_ok($$ select public.react_to_checkin('c3000000-0000-0000-0000-000000000001', '😀') $$, 'P0001', 'invalid_emoji',
  'only the fixed set of emoji');
select throws_ok($$ select public.react_to_checkin('c3000000-0000-0000-0000-000000000002', '🔥') $$, 'P0001', 'checkin_not_found',
  'a friend cannot react to a private habit');
select throws_ok($$ insert into public.checkin_reactions (checkin_id, user_id, emoji)
  values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000003', '🔥') $$, '42501', null,
  'nobody writes a reaction in someone else''s name');
reset role;
select is((select count(*)::int from public.notifications where type = 'checkin_reaction'
  and user_id = 'c1000000-0000-0000-0000-000000000001'), 1, 'react + change = one notification for the owner');
select is((select payload->>'habit_name' from public.notifications where type = 'checkin_reaction'), 'Leer',
  'the notification names the habit');
select ok((select pushed_at is null from public.notifications where type = 'checkin_reaction'), 'and is waiting to be pushed');

-- remove, react again: still one notification (at most one push per reactor per check-in)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select is(public.react_to_checkin('c3000000-0000-0000-0000-000000000001', null), null, 'a reaction can be removed');
select is((select count(*)::int from public.checkin_reactions), 0, 'removed');
select is(public.react_to_checkin('c3000000-0000-0000-0000-000000000001', '❤️'), '❤️', 'and added back');
-- the friend sees the owner's check-in reactions; can delete only their own
reset role;
insert into public.checkin_reactions (checkin_id, user_id, emoji)
  values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000004', '👏');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.checkin_reactions), 2, 'a friend of the owner sees every reaction on the check-in');
delete from public.checkin_reactions where user_id = 'c1000000-0000-0000-0000-000000000004';
select is((select count(*)::int from public.checkin_reactions), 2, 'and cannot remove someone else''s');
select is((select array_agg(display_name order by display_name) from public.checkin_reactions_for(array['c3000000-0000-0000-0000-000000000001'::uuid])),
  array['Fede Fri', 'Omar Off'], 'checkin_reactions_for: the page''s reactions with each reactor''s name in one read');
reset role;
select is((select count(*)::int from public.notifications where type = 'checkin_reaction'
  and user_id = 'c1000000-0000-0000-0000-000000000001'), 1, 'remove + react again does not notify twice');

-- ============================================================ stranger
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select is((select count(*)::int from public.checkin_reactions), 0, 'a stranger reads no reactions');
select is((select count(*)::int from public.checkin_reactions_for(array['c3000000-0000-0000-0000-000000000001'::uuid])), 0,
  'not even through checkin_reactions_for');
select throws_ok($$ select public.react_to_checkin('c3000000-0000-0000-0000-000000000001', '🔥') $$, 'P0001', 'checkin_not_found',
  'a stranger cannot react');
select throws_ok($$ insert into public.checkin_reactions (checkin_id, user_id, emoji)
  values ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000003', '🔥') $$, '42501', null,
  'nor insert directly');

-- ============================================================ owner
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select is(public.react_to_checkin('c3000000-0000-0000-0000-000000000002', '🔥'), '🔥', 'the owner can react to their own check-in');
-- a friend with social pushes off: the in-app row is stored already pushed
reset role;
update public.profiles set notify_social = false where id = 'c1000000-0000-0000-0000-000000000004';
set local role authenticated;
select is(public.react_to_checkin('c3000000-0000-0000-0000-000000000004', '👏'), '👏', 'the owner reacts to a friend');
reset role;
select is((select count(*)::int from public.notifications where type = 'checkin_reaction'
  and user_id = 'c1000000-0000-0000-0000-000000000001'), 1, 'no notification for your own check-in');
select ok((select pushed_at is not null from public.notifications where type = 'checkin_reaction'
  and user_id = 'c1000000-0000-0000-0000-000000000004'), 'social pushes off: the row is stored but never pushed');

-- a rejected check-in takes no reactions
insert into public.checkins (id, habit_id, user_id, local_date, rejected_at, rejected_by, reject_reason) values
  ('c3000000-0000-0000-0000-000000000005', 'c2000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
   current_date - 1, now(), 'c1000000-0000-0000-0000-000000000002', 'unclear');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select throws_ok($$ select public.react_to_checkin('c3000000-0000-0000-0000-000000000005', '🔥') $$, 'P0001', 'checkin_not_found',
  'a rejected check-in cannot be reacted to');
reset role;

-- a banned owner (social pushes on) gets the in-app row, never a push
update public.profiles set notify_social = true where id = 'c1000000-0000-0000-0000-000000000004';
update auth.users set banned_until = now() + interval '1 day' where id = 'c1000000-0000-0000-0000-000000000004';
insert into public.checkins (id, habit_id, user_id, local_date) values
  ('c3000000-0000-0000-0000-000000000006', 'c2000000-0000-0000-0000-000000000004', 'c1000000-0000-0000-0000-000000000004', current_date - 1);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select public.react_to_checkin('c3000000-0000-0000-0000-000000000006', '💪');
reset role;
select ok((select pushed_at is not null from public.notifications where type = 'checkin_reaction'
  and payload->>'checkin_id' = 'c3000000-0000-0000-0000-000000000006'), 'a banned owner is never pushed');

select * from finish();
rollback;
