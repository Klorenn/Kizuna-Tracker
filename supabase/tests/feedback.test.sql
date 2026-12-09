begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id) values
  ('fb000000-0000-0000-0000-000000000001'),
  ('fb000000-0000-0000-0000-000000000002');

select ok((select relrowsecurity from pg_class where oid = 'public.feedback'::regclass),
  'feedback enforces row level security');
select ok(has_table_privilege('authenticated', 'public.feedback', 'SELECT'),
  'a signed-in user can read feedback through its owner policy');
select ok(not has_table_privilege('authenticated', 'public.feedback', 'INSERT')
  and not has_table_privilege('authenticated', 'public.feedback', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.feedback', 'DELETE'),
  'clients cannot write feedback directly');
select ok(not has_function_privilege('anon', 'public.submit_feedback(text,text,text,text)', 'EXECUTE'),
  'anonymous callers cannot submit feedback');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"fb000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

select lives_ok($$ select public.submit_feedback('bug', '   trimmed body text   ', 'native', '1.2.3') $$,
  'a signed-in user can submit feedback');
select is((select body from public.feedback where user_id = 'fb000000-0000-0000-0000-000000000001'),
  'trimmed body text', 'the stored body is trimmed');
select throws_ok($$ select public.submit_feedback('bug', '   short   ', null, null) $$,
  '23514', null, 'a too-short body is rejected');
select throws_ok($$ select public.submit_feedback('spam', 'a perfectly long body', null, null) $$,
  '23514', null, 'an unknown kind is rejected');

select lives_ok($$ select public.submit_feedback('idea', 'feedback number ' || g, 'browser', null) from generate_series(2, 10) g $$,
  'a user can submit up to 10 feedback items per day');
select throws_ok($$ select public.submit_feedback('idea', 'one feedback too many', null, null) $$,
  null, 'feedback_rate_limited', 'the 11th feedback in 24h is rate limited');

select set_config('request.jwt.claims', '{"sub":"fb000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.feedback), 0, 'a user cannot see anyone else''s feedback');

reset role;
select * from finish();
rollback;
