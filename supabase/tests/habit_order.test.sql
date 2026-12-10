begin;
-- supabase/seed.sql loads local test users; these tests build their own fixtures inside
-- this transaction, so clear the seed first (rolled back at the end).
truncate public.profiles cascade;
delete from auth.users where email like '%@example.com';
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id) values ('a7000000-0000-0000-0000-000000000001'), ('a7000000-0000-0000-0000-000000000002');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('a7000000-0000-0000-0000-000000000001', 'order_me', 'O', 'Me', '1990-01-01', now(), 'America/Santiago'),
  ('a7000000-0000-0000-0000-000000000002', 'order_ot', 'O', 'Ot', '1990-01-01', now(), 'America/Santiago');

-- ============================================================ column
select has_column('public', 'habits', 'position', 'habits.position exists');
select col_not_null('public', 'habits', 'position', 'every habit has a position');
select ok(not has_column_privilege('authenticated', 'public.habits', 'position', 'UPDATE'), 'clients reorder only through move_habit');
select ok(not has_function_privilege('anon', 'public.move_habit(uuid, text)', 'EXECUTE'), 'anon cannot reorder');

-- new habits go last (per owner)
insert into public.habits (id, user_id, name, icon, frequency_type, requires_photo, visibility) values
  ('a8000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001', 'Uno', 'book', 'daily', false, 'friends');
insert into public.habits (id, user_id, name, icon, frequency_type, requires_photo, visibility) values
  ('a8000000-0000-0000-0000-000000000002', 'a7000000-0000-0000-0000-000000000001', 'Dos', 'book', 'daily', false, 'friends');
insert into public.habits (id, user_id, name, icon, frequency_type, requires_photo, visibility) values
  ('a8000000-0000-0000-0000-000000000003', 'a7000000-0000-0000-0000-000000000001', 'Tres', 'book', 'daily', false, 'friends');
insert into public.habits (id, user_id, name, icon, frequency_type, requires_photo, visibility) values
  ('a8000000-0000-0000-0000-000000000009', 'a7000000-0000-0000-0000-000000000002', 'Otro', 'book', 'daily', false, 'friends');

select is((select array_agg(name order by position) from public.habits where user_id = 'a7000000-0000-0000-0000-000000000001'),
  array['Uno', 'Dos', 'Tres'], 'each new habit goes last');
select is((select position from public.habits where id = 'a8000000-0000-0000-0000-000000000009'), 0, 'positions are per owner');

-- ============================================================ move_habit
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a7000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select is(public.move_habit('a8000000-0000-0000-0000-000000000003', 'up'), true, 'move Tres up');
select is((select array_agg(name order by position) from public.habits), array['Uno', 'Tres', 'Dos'], 'it swapped with Dos');
select is(public.move_habit('a8000000-0000-0000-0000-000000000001', 'up'), false, 'the first one cannot go up');
select is(public.move_habit('a8000000-0000-0000-0000-000000000002', 'down'), false, 'the last one cannot go down');
select is(public.move_habit('a8000000-0000-0000-0000-000000000001', 'down'), true, 'move Uno down');
select is((select array_agg(name order by position) from public.habits), array['Tres', 'Uno', 'Dos'], 'now Tres, Uno, Dos');
select throws_ok($$ select public.move_habit('a8000000-0000-0000-0000-000000000009', 'up') $$, 'P0001', 'habit_not_found',
  'nobody reorders someone else''s habits');
select throws_ok($$ select public.move_habit('a8000000-0000-0000-0000-000000000001', 'left') $$, 'P0001', 'invalid_direction',
  'only up or down');
reset role;

-- archived habits are skipped: Uno (middle) archived, Tres moves down past it to swap with Dos
update public.habits set archived_at = now() where id = 'a8000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a7000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select is(public.move_habit('a8000000-0000-0000-0000-000000000003', 'down'), true, 'archived habits do not block a move');
select is((select array_agg(name order by position) from public.habits where archived_at is null), array['Dos', 'Tres'],
  'the live list is reordered');
reset role;

select * from finish();
rollback;
