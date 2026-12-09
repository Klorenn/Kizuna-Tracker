begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id) values
  ('f8000000-0000-0000-0000-000000000001'),
  ('f8000000-0000-0000-0000-000000000002');
insert into public.subscription_entitlements (user_id, plan, status, expires_at) values
  ('f8000000-0000-0000-0000-000000000001', 'monthly', 'active', now() + interval '1 month'),
  ('f8000000-0000-0000-0000-000000000002', 'annual', 'active', now() + interval '1 year');
insert into public.google_play_subscription_tokens (token_hash, user_id, product_id, plan, state, expires_at) values
  (repeat('a', 64), 'f8000000-0000-0000-0000-000000000001', 'kizuna_plus', 'monthly', 'SUBSCRIPTION_STATE_ACTIVE', now() + interval '1 month');

select ok((select relrowsecurity from pg_class where oid = 'public.subscription_entitlements'::regclass),
  'subscription entitlements enforce row level security');
select ok((select relrowsecurity from pg_class where oid = 'public.google_play_subscription_tokens'::regclass),
  'purchase token hashes enforce row level security');
select ok(has_table_privilege('authenticated', 'public.subscription_entitlements', 'SELECT'),
  'a signed-in user can read their entitlement through its owner policy');
select ok(not has_table_privilege('authenticated', 'public.subscription_entitlements', 'INSERT'),
  'clients cannot create entitlements');
select ok(not has_table_privilege('authenticated', 'public.subscription_entitlements', 'UPDATE'),
  'clients cannot alter entitlements');
select ok(not has_table_privilege('authenticated', 'public.google_play_subscription_tokens', 'SELECT'),
  'clients cannot read purchase token hashes');
select ok(not has_table_privilege('authenticated', 'public.google_play_subscription_tokens', 'INSERT'),
  'clients cannot register purchase tokens');
select ok(has_table_privilege('service_role', 'public.google_play_subscription_tokens', 'SELECT')
  and has_table_privilege('service_role', 'public.google_play_subscription_tokens', 'INSERT')
  and has_table_privilege('service_role', 'public.google_play_subscription_tokens', 'UPDATE'),
  'only the server service role can maintain purchase token hashes');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f8000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select is((select count(*)::int from public.subscription_entitlements), 1, 'a user sees only their own Plus entitlement');
select throws_ok($$ select count(*) from public.google_play_subscription_tokens $$, '42501', null, 'clients cannot read purchase token hashes even when they own the subscription');
reset role;

select * from finish();
rollback;
