begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Fixtures (this test builds its own rows; rolled back at the end).
--   01 caller, 02 visible stranger, 03 hidden_by_admin stranger (also discoverable), 04 own-privacy stranger
insert into auth.users (id) values
  ('f9200000-0000-0000-0000-000000000001'),
  ('f9200000-0000-0000-0000-000000000002'),
  ('f9200000-0000-0000-0000-000000000003'),
  ('f9200000-0000-0000-0000-000000000004');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone, discoverable) values
  ('f9200000-0000-0000-0000-000000000001', 'hid_caller', 'Cal', 'Ler', '1990-01-01', now(), 'UTC', true),
  ('f9200000-0000-0000-0000-000000000002', 'hid_vis', 'Vis', 'Ible', '1990-01-01', now(), 'UTC', true),
  ('f9200000-0000-0000-0000-000000000003', 'hid_adm', 'Adm', 'Hidden', '1990-01-01', now(), 'UTC', true),
  ('f9200000-0000-0000-0000-000000000004', 'hid_own', 'Own', 'Private', '1990-01-01', now(), 'UTC', false);

-- column + default
select has_column('public', 'profiles', 'hidden_by_admin', 'profiles.hidden_by_admin exists');
select col_not_null('public', 'profiles', 'hidden_by_admin', 'hidden_by_admin is not null');
select col_default_is('public', 'profiles', 'hidden_by_admin', 'false', 'hidden_by_admin defaults to false');

-- authenticated cannot write it; discoverable stays user-controlled
select is(has_column_privilege('authenticated', 'public.profiles', 'hidden_by_admin', 'UPDATE'), false, 'authenticated has no UPDATE on hidden_by_admin');
select is(has_column_privilege('authenticated', 'public.profiles', 'hidden_by_admin', 'INSERT'), false, 'authenticated has no INSERT on hidden_by_admin');
select is(has_column_privilege('authenticated', 'public.profiles', 'discoverable', 'UPDATE'), true, 'discoverable stays user-controlled');

-- admin_stats: compare the same data with the account shown vs hidden
create temp table s_shown as select public.admin_stats() as j;
update public.profiles set hidden_by_admin = true where id = 'f9200000-0000-0000-0000-000000000003';
create temp table s_hidden as select public.admin_stats() as j;

select is(((select j from s_shown)->>'users_total')::int - ((select j from s_hidden)->>'users_total')::int, 1, 'users_total excludes hidden accounts');
select is(((select j from s_shown)->>'users_new_7d')::int - ((select j from s_hidden)->>'users_new_7d')::int, 1, 'users_new_7d excludes hidden accounts');
select is(((select j from s_shown)->>'users_new_30d')::int - ((select j from s_hidden)->>'users_new_30d')::int, 1, 'users_new_30d excludes hidden accounts');

-- activity: a hidden user's check-in does not count
insert into public.habits (id, user_id, name, icon, frequency_type) values
  ('f9200000-0000-0000-0000-0000000000a3', 'f9200000-0000-0000-0000-000000000003', 'h', 'x', 'daily');
insert into public.checkins (user_id, habit_id, local_date) values
  ('f9200000-0000-0000-0000-000000000003', 'f9200000-0000-0000-0000-0000000000a3', current_date);
select is((select public.admin_stats()->>'active_7d'), (select j->>'active_7d' from s_hidden), 'active_7d ignores hidden accounts');
select is((select public.admin_stats()->'checkins_daily'), (select j->'checkins_daily' from s_hidden), 'checkins_daily ignores hidden accounts');

insert into public.plus_grants (user_id, expires_at, reason) values ('f9200000-0000-0000-0000-000000000003', now() + interval '1 month', 'x');
select is((select public.admin_stats()->>'plus_gifted'), (select j->>'plus_gifted' from s_hidden), 'plus_gifted ignores hidden accounts');

-- discovery: not suggested, not found by search, still found by exact @username
set local role authenticated;
select set_config('request.jwt.claim.sub', 'f9200000-0000-0000-0000-000000000001', true);
select is((select count(*)::int from public.discover_people(null, 50, 0) where username = 'hid_adm'), 0, 'hidden_by_admin is not suggested');
select is((select count(*)::int from public.discover_people('hid_a', 50, 0) where username = 'hid_adm'), 0, 'hidden_by_admin is not found by partial search');
select is((select count(*)::int from public.discover_people('hid_adm', 50, 0) where username = 'hid_adm'), 1, 'exact @username still finds a hidden_by_admin account');
reset role;

select * from finish();
rollback;
