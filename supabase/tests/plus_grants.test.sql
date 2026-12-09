begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id) values
  ('f9000000-0000-0000-0000-000000000001'),
  ('f9000000-0000-0000-0000-000000000002');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('f9000000-0000-0000-0000-000000000001', 'grant_one', 'A', 'One', '1990-01-01', now(), 'UTC'),
  ('f9000000-0000-0000-0000-000000000002', 'grant_two', 'B', 'Two', '1990-01-01', now(), 'UTC');
insert into public.plus_grants (user_id, expires_at, reason) values
  ('f9000000-0000-0000-0000-000000000001', now() + interval '1 month', 'one'),
  ('f9000000-0000-0000-0000-000000000002', now() + interval '1 month', 'two');

select ok((select relrowsecurity from pg_class where oid = 'public.plus_grants'::regclass), 'plus grants enforce row level security');
select ok(has_table_privilege('authenticated', 'public.plus_grants', 'SELECT'), 'a signed-in user can read grants through the owner policy');
select ok(not has_table_privilege('authenticated', 'public.plus_grants', 'INSERT'), 'clients cannot insert grants');
select ok(not has_table_privilege('authenticated', 'public.plus_grants', 'UPDATE'), 'clients cannot update grants');
select ok(not has_table_privilege('authenticated', 'public.plus_grants', 'DELETE'), 'clients cannot delete grants');
select ok(not has_function_privilege('anon', 'public.grant_plus(text,int,text)', 'EXECUTE'), 'anon cannot execute grant_plus');
select ok(not has_function_privilege('authenticated', 'public.grant_plus(text,int,text)', 'EXECUTE'), 'authenticated cannot execute grant_plus');
select ok(not has_function_privilege('anon', 'public.revoke_plus_grant(uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.revoke_plus_grant(uuid)', 'EXECUTE'), 'clients cannot execute revoke_plus_grant');
select ok(has_function_privilege('service_role', 'public.grant_plus(text,int,text)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.revoke_plus_grant(uuid)', 'EXECUTE'), 'service role can execute both functions');

-- grant_plus extends from the later of now() and the latest active expiry (user one has now()+1 month)
select public.grant_plus('grant_one', 2, 'extend');
select ok((select max(expires_at) from public.plus_grants where user_id = 'f9000000-0000-0000-0000-000000000001')
  between now() + interval '3 months' - interval '1 minute' and now() + interval '3 months' + interval '1 minute',
  'grant_plus extends from the latest active grant');
select throws_ok($$ select public.grant_plus('grant_one', 37, 'too long') $$, 'P0001', null, 'grant_plus rejects months over 36');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f9000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select is((select count(*)::int from public.plus_grants), 2, 'a user sees only their own grants');
select throws_ok($$ insert into public.plus_grants (user_id, expires_at, reason) values ('f9000000-0000-0000-0000-000000000001', now(), 'x') $$, '42501', null, 'clients cannot insert grants under RLS');
reset role;

select * from finish();
rollback;
