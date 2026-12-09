begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

-- Baseline before fixtures (the local DB may hold seed rows).
create temp table base as select public.admin_stats() as j;

insert into auth.users (id, email, created_at) values
  ('ad000000-0000-0000-0000-00000000000a', 'admintest-a@example.com', now() - interval '40 days'),
  ('ad000000-0000-0000-0000-00000000000b', 'admintest-b@example.com', now() - interval '3 days'),
  ('ad000000-0000-0000-0000-00000000000c', 'admintest-c@example.com', now() - interval '2 days');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone, created_at, deleted_at) values
  ('ad000000-0000-0000-0000-00000000000a', 'adm_a', 'Zorbo', 'Quill', '1990-01-01', now(), 'UTC', now() - interval '40 days', null),
  ('ad000000-0000-0000-0000-00000000000b', 'adm_a2', 'Bee', 'Other', '1990-01-01', now(), 'UTC', now() - interval '3 days', null),
  ('ad000000-0000-0000-0000-00000000000c', 'adm_gone', 'Cee', 'Gone', '1990-01-01', now(), 'UTC', now() - interval '2 days', now());
insert into public.habits (id, user_id, name, icon, frequency_type, visibility, log_type) values
  ('ba000000-0000-0000-0000-00000000000a', 'ad000000-0000-0000-0000-00000000000a', 'Gimnasio', 'barbell', 'daily', 'friends', 'workout');
insert into public.checkins (habit_id, user_id, local_date) values
  ('ba000000-0000-0000-0000-00000000000a', 'ad000000-0000-0000-0000-00000000000a', current_date),
  ('ba000000-0000-0000-0000-00000000000a', 'ad000000-0000-0000-0000-00000000000a', current_date - 2);
insert into public.checkins (habit_id, user_id, local_date, rejected_at, rejected_by, reject_reason) values
  ('ba000000-0000-0000-0000-00000000000a', 'ad000000-0000-0000-0000-00000000000a', current_date - 1, now(), 'ad000000-0000-0000-0000-00000000000a', 'other');
insert into public.subscription_entitlements (user_id, plan, status, expires_at) values
  ('ad000000-0000-0000-0000-00000000000b', 'monthly', 'active', now() + interval '1 month');
insert into public.plus_grants (user_id, expires_at, reason, revoked_at) values
  ('ad000000-0000-0000-0000-00000000000a', now() + interval '1 month', 'active', null),
  ('ad000000-0000-0000-0000-00000000000a', now() + interval '1 month', 'revoked', now());
insert into public.feedback (user_id, kind, body) values
  ('ad000000-0000-0000-0000-00000000000a', 'bug', 'admin panel fixture body text');
insert into public.client_errors (kind, message, ua_kind, fingerprint, bucket, count, last_seen_at) values
  ('error', 'admin fixture now', 'browser', 'admin-fixture-now', now(), 4, now()),
  ('error', 'admin fixture old', 'browser', 'admin-fixture-old', now() - interval '2 days', 1, now() - interval '2 days');

-- admin_actions
select ok((select relrowsecurity from pg_class where oid = 'public.admin_actions'::regclass), 'admin_actions enforces RLS');
select ok(not has_table_privilege('authenticated', 'public.admin_actions', 'SELECT')
  and not has_table_privilege('authenticated', 'public.admin_actions', 'INSERT')
  and not has_table_privilege('authenticated', 'public.admin_actions', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.admin_actions', 'DELETE'), 'authenticated has no privileges on admin_actions');
select ok(not has_table_privilege('anon', 'public.admin_actions', 'SELECT')
  and not has_table_privilege('anon', 'public.admin_actions', 'INSERT')
  and not has_table_privilege('anon', 'public.admin_actions', 'UPDATE')
  and not has_table_privilege('anon', 'public.admin_actions', 'DELETE'), 'anon has no privileges on admin_actions');
select throws_ok($$ insert into public.admin_actions (admin_id, target_user_id, action) values ('ad000000-0000-0000-0000-00000000000a', 'ad000000-0000-0000-0000-00000000000b', 'delete') $$, '23514', null, 'action must be in the allowlist');
select throws_ok($$ insert into public.admin_actions (admin_id, target_user_id, action, detail) values ('ad000000-0000-0000-0000-00000000000a', 'ad000000-0000-0000-0000-00000000000b', 'suspend', repeat('x', 201)) $$, '23514', null, 'detail is capped at 200 chars');
select lives_ok($$ insert into public.admin_actions (admin_id, target_user_id, action, detail) values ('ad000000-0000-0000-0000-00000000000a', 'ad000000-0000-0000-0000-00000000000b', 'suspend', repeat('x', 200)) $$, 'a valid action inserts');
select ok(has_table_privilege('service_role', 'public.admin_actions', 'INSERT'), 'service_role can insert admin_actions');
select ok(exists (select 1 from pg_indexes where indexname = 'admin_actions_target_idx')
  and exists (select 1 from pg_indexes where indexname = 'admin_actions_created_idx')
  and exists (select 1 from pg_indexes where indexname = 'checkins_local_date_idx'), 'indexes exist');

-- function privileges
select ok(not has_function_privilege('anon', 'public.admin_stats()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.admin_stats()', 'EXECUTE')
  and has_function_privilege('service_role', 'public.admin_stats()', 'EXECUTE'), 'admin_stats is service_role only');
select ok(not has_function_privilege('anon', 'public.admin_search_users(text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.admin_search_users(text)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.admin_search_users(text)', 'EXECUTE'), 'admin_search_users is service_role only');
select ok(not has_function_privilege('anon', 'public.admin_revoke_sessions(uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.admin_revoke_sessions(uuid)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.admin_revoke_sessions(uuid)', 'EXECUTE'), 'admin_revoke_sessions is service_role only');

-- admin_stats deltas (checked as a superuser, before any role switch)
create temp table cur as select public.admin_stats() as j;
select is((select (c.j->>'users_total')::int - (b.j->>'users_total')::int from cur c, base b), 2, 'users_total grew by the two live users');
select is((select (c.j->>'users_new_7d')::int - (b.j->>'users_new_7d')::int from cur c, base b), 1, 'users_new_7d grew by 1');
select is((select (c.j->>'users_new_30d')::int - (b.j->>'users_new_30d')::int from cur c, base b), 1, 'users_new_30d grew by 1');
select is((select (c.j->>'users_deleted')::int - (b.j->>'users_deleted')::int from cur c, base b), 1, 'users_deleted grew by 1');
select is((select (c.j->>'active_7d')::int - (b.j->>'active_7d')::int from cur c, base b), 1, 'active_7d grew by 1');
select is((select jsonb_array_length(j->'checkins_daily') from cur), 14, 'checkins_daily has 14 days');
select is((select j->'checkins_daily'->13->>'date' from cur), current_date::text, 'checkins_daily ends today');
select is((select (c.j->'checkins_daily'->13->>'count')::int - (b.j->'checkins_daily'->13->>'count')::int from cur c, base b), 1, 'today count grew by 1');
select is((select (c.j->'checkins_daily'->12->>'count')::int - (b.j->'checkins_daily'->12->>'count')::int from cur c, base b), 0, 'rejected check-in is not counted');
select is((select (c.j->>'plus_gifted')::int - (b.j->>'plus_gifted')::int from cur c, base b), 1, 'plus_gifted grew by 1');
select is((select (c.j->>'errors_24h')::int - (b.j->>'errors_24h')::int from cur c, base b), 4, 'errors_24h grew by 4');
select is((select (c.j->>'feedback_new')::int - (b.j->>'feedback_new')::int from cur c, base b), 1, 'feedback_new grew by 1');
select ok((select exists (select 1 from jsonb_array_elements(j->'subscriptions') e where e->>'plan' = 'monthly' and e->>'status' = 'active') from cur), 'subscriptions lists monthly/active');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"ad000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ select public.admin_stats() $$, '42501', null, 'authenticated cannot call admin_stats');
reset role;

-- search
select is((select count(*)::int from public.admin_search_users('a')), 0, 'one char returns nothing');
select is((select count(*)::int from public.admin_search_users('  ')), 0, 'blank returns nothing');
select results_eq($$ select id, email from public.admin_search_users('admintest-a@') $$,
  $$ values ('ad000000-0000-0000-0000-00000000000a'::uuid, 'admintest-a@example.com'::text) $$, 'email fragment finds A only');
select results_eq($$ select id from public.admin_search_users('adm_a') $$,
  $$ values ('ad000000-0000-0000-0000-00000000000a'::uuid), ('ad000000-0000-0000-0000-00000000000b'::uuid) $$, 'exact username sorts first');
select results_eq($$ select id from public.admin_search_users('zorbo quill') $$,
  $$ values ('ad000000-0000-0000-0000-00000000000a'::uuid) $$, 'full name finds A');
select is((select count(*)::int from public.admin_search_users('%%')) + (select count(*)::int from public.admin_search_users('__')), 0, 'wildcards are escaped');
select ok((select deleted_at is not null from public.admin_search_users('adm_gone')), 'deleted user is found with deleted_at');

-- bulk + sessions
insert into auth.users (id, email)
  select ('be000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'bulk' || g || '@example.com' from generate_series(1, 55) g;
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone)
  select ('be000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'bulk_' || g, 'Bulk', 'User', '1990-01-01', now(), 'UTC' from generate_series(1, 55) g;
select is((select count(*)::int from public.admin_search_users('bulk_')), 50, 'search is capped at 50');

insert into auth.sessions (id, user_id) values
  ('5e000000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-00000000000a'),
  ('5e000000-0000-0000-0000-000000000002', 'ad000000-0000-0000-0000-00000000000a'),
  ('5e000000-0000-0000-0000-000000000003', 'ad000000-0000-0000-0000-00000000000b');
select public.admin_revoke_sessions('ad000000-0000-0000-0000-00000000000a');
select is((select count(*)::int from auth.sessions where user_id = 'ad000000-0000-0000-0000-00000000000a'), 0, 'A sessions revoked');
select is((select count(*)::int from auth.sessions where user_id = 'ad000000-0000-0000-0000-00000000000b'), 1, 'B session kept');

select * from finish();
rollback;
