begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Fixtures sit far in the future so they are always the newest rows, whatever the seed holds.
insert into auth.users (id, email, created_at, last_sign_in_at) values
  ('a1000000-0000-0000-0000-000000000001', 'listtest-1@example.com', now() + interval '1001 days', now()),
  ('a1000000-0000-0000-0000-000000000002', 'listtest-2@example.com', now() + interval '1002 days', null),
  ('a1000000-0000-0000-0000-000000000003', 'listtest-3@example.com', now() + interval '1003 days', null);
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone, created_at, deleted_at) values
  ('a1000000-0000-0000-0000-000000000001', 'list_one', 'Uno', 'Lista', '1990-01-01', now(), 'UTC', now() + interval '1001 days', null),
  ('a1000000-0000-0000-0000-000000000002', 'list_two', 'Dos', 'Lista', '1990-01-01', now(), 'UTC', now() + interval '1002 days', null),
  ('a1000000-0000-0000-0000-000000000003', 'list_gone', 'Tres', 'Lista', '1990-01-01', now(), 'UTC', now() + interval '1003 days', now());

-- privileges
select ok(not has_function_privilege('anon', 'public.admin_list_users(integer, integer)', 'EXECUTE'), 'anon cannot execute admin_list_users');
select ok(not has_function_privilege('authenticated', 'public.admin_list_users(integer, integer)', 'EXECUTE'), 'authenticated cannot execute admin_list_users');
select ok(has_function_privilege('service_role', 'public.admin_list_users(integer, integer)', 'EXECUTE'), 'service_role can execute admin_list_users');
select ok((select prosecdef from pg_proc where oid = 'public.admin_list_users(integer, integer)'::regprocedure), 'admin_list_users is security definer');
select ok((select 'search_path=""' = any(proconfig) from pg_proc where oid = 'public.admin_list_users(integer, integer)'::regprocedure), 'admin_list_users pins an empty search_path');

-- ordering: newest first, deleted accounts included
select results_eq(
  $$ select username from public.admin_list_users(3, 0) $$,
  $$ values ('list_gone'::text), ('list_two'), ('list_one') $$,
  'newest first, deleted accounts included');
select ok((select deleted_at is not null from public.admin_list_users(1, 0)), 'deleted_at is returned');
select is((select email from public.admin_list_users(1, 2)), 'listtest-1@example.com', 'email and offset');

-- pagination
select results_eq(
  $$ select username from public.admin_list_users(1, 1) $$,
  $$ values ('list_two'::text) $$,
  'limit and offset page through');

-- total
select is((select distinct total from public.admin_list_users(2, 0)), (select count(*) from public.profiles p join auth.users u on u.id = p.id), 'total counts every account, not the page');
select is((select count(*) from public.admin_list_users(2, 0)), 2::bigint, 'page holds p_limit rows');

-- clamping
select is((select count(*) from public.admin_list_users(0, 0)), 1::bigint, 'p_limit below 1 clamps to 1');
select ok((select count(*) from public.admin_list_users(1000, 0)) <= 100, 'p_limit above 100 clamps to 100');
select results_eq(
  $$ select username from public.admin_list_users(1, -5) $$,
  $$ values ('list_gone'::text) $$,
  'negative offset clamps to 0');

select * from finish();
rollback;
