begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id) values
  ('f9100000-0000-0000-0000-000000000001'),
  ('f9100000-0000-0000-0000-000000000002');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('f9100000-0000-0000-0000-000000000001', 'forever_one', 'A', 'One', '1990-01-01', now(), 'UTC'),
  ('f9100000-0000-0000-0000-000000000002', 'forever_two', 'B', 'Two', '1990-01-01', now(), 'UTC');

create temp table base as select public.admin_stats() as j;

select col_is_null('public', 'plus_grants', 'expires_at', 'a gift may have no end date (NULL = forever)');

-- user one: a timed gift first, then forever on top (forever supersedes)
select public.grant_plus('forever_one', 2, 'timed');
select lives_ok($$ select public.grant_plus('forever_one', null, 'para siempre') $$, 'a forever gift can go on top of a timed one');
select is((select count(*)::int from public.plus_grants
  where user_id = 'f9100000-0000-0000-0000-000000000001' and expires_at is null and revoked_at is null), 1,
  'grant_plus with NULL months stores a gift with no end date');

-- stacking rule: while a forever gift is active, any new gift is refused
select throws_ok($$ select public.grant_plus('forever_one', 3, 'more') $$, 'P0001', 'plus_forever_active',
  'a timed gift on top of an active forever gift is refused');
select throws_ok($$ select public.grant_plus('forever_one', null, 'again') $$, 'P0001', 'plus_forever_active',
  'a second forever gift is refused too');

-- months validation unchanged for timed gifts
select throws_ok($$ select public.grant_plus('forever_two', 0, 'zero') $$, 'P0001', null, 'months below 1 are still rejected');
select throws_ok($$ select public.grant_plus('forever_two', 37, 'too long') $$, 'P0001', null, 'months over 36 are still rejected');

-- admin_stats counts a forever gift as an active gift
select is((select (public.admin_stats()->>'plus_gifted')::int - (b.j->>'plus_gifted')::int from base b), 1,
  'admin_stats counts a forever gift as gifted Plus');

-- the owner reads their own forever gift through RLS
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f9100000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select is((select count(*)::int from public.plus_grants where expires_at is null), 1, 'the owner sees their forever gift');
reset role;

-- revoke ends it; a new timed gift then stacks from the remaining timed gift, not from "forever"
select public.revoke_plus_grant((select id from public.plus_grants
  where user_id = 'f9100000-0000-0000-0000-000000000001' and expires_at is null));
select is((select count(*)::int from public.plus_grants
  where user_id = 'f9100000-0000-0000-0000-000000000001' and expires_at is null and revoked_at is null), 0,
  'revoke_plus_grant ends a forever gift');
select lives_ok($$ select public.grant_plus('forever_one', 1, 'after revoke') $$, 'a timed gift works again after revoking forever');
select ok((select max(expires_at) from public.plus_grants where user_id = 'f9100000-0000-0000-0000-000000000001' and revoked_at is null)
  between now() + interval '3 months' - interval '1 minute' and now() + interval '3 months' + interval '1 minute',
  'after revoke, a new gift stacks on the remaining timed gift');

-- privileges unchanged
select ok(not has_function_privilege('anon', 'public.grant_plus(text,int,text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.grant_plus(text,int,text)', 'EXECUTE'), 'clients still cannot execute grant_plus');
select ok(has_function_privilege('service_role', 'public.grant_plus(text,int,text)', 'EXECUTE'), 'service role can still execute grant_plus');
select ok(not has_table_privilege('authenticated', 'public.plus_grants', 'UPDATE'), 'clients still cannot update grants');

select * from finish();
rollback;
