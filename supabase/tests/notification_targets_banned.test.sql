begin;
-- supabase/seed.sql loads local test users; these tests build their own fixtures inside
-- this transaction, so clear the seed first (rolled back at the end).
truncate public.profiles cascade;
delete from auth.users where email like '%@example.com';
create extension if not exists pgtap with schema extensions;
select plan(8);

-- 01 live, 02 banned until tomorrow, 03 ban already over, 04 banned app-only user
insert into auth.users (id) values ('b9000000-0000-0000-0000-000000000001');
insert into auth.users (id, banned_until) values
  ('b9000000-0000-0000-0000-000000000002', now() + interval '1 day'),
  ('b9000000-0000-0000-0000-000000000003', now() - interval '1 day'),
  ('b9000000-0000-0000-0000-000000000004', now() + interval '100 years');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('b9000000-0000-0000-0000-000000000001', 'nt_live', 'N', 'Live', '1990-01-01', now(), 'America/Santiago'),
  ('b9000000-0000-0000-0000-000000000002', 'nt_ban', 'N', 'Ban', '1990-01-01', now(), 'America/Santiago'),
  ('b9000000-0000-0000-0000-000000000003', 'nt_was', 'N', 'Was', '1990-01-01', now(), 'America/Santiago'),
  ('b9000000-0000-0000-0000-000000000004', 'nt_app', 'N', 'App', '1990-01-01', now(), 'America/Santiago');
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
  ('b9000000-0000-0000-0000-000000000001', 'https://fcm.googleapis.com/fcm/send/nt1', 'k', 'a'),
  ('b9000000-0000-0000-0000-000000000002', 'https://fcm.googleapis.com/fcm/send/nt2', 'k', 'a'),
  ('b9000000-0000-0000-0000-000000000003', 'https://fcm.googleapis.com/fcm/send/nt3', 'k', 'a');
insert into public.device_push_tokens (user_id, token) values
  ('b9000000-0000-0000-0000-000000000004', 'ExponentPushToken[ntbanned00000001]');

select is((select array_agg(user_id order by user_id) from public.notification_targets('streak_risk')),
  array['b9000000-0000-0000-0000-000000000001', 'b9000000-0000-0000-0000-000000000003']::uuid[],
  'streak_risk skips users banned right now (web or app-only)');
select is((select array_agg(user_id order by user_id) from public.notification_targets('weekly_summary')),
  array['b9000000-0000-0000-0000-000000000001', 'b9000000-0000-0000-0000-000000000003']::uuid[],
  'so does weekly_summary');
select ok(exists (select 1 from public.notification_targets('streak_risk') where user_id = 'b9000000-0000-0000-0000-000000000003'),
  'a ban that already ended does not count');
select is((select count(*)::int from public.notification_targets('bogus')), 0, 'an unknown kind has no targets');

-- same signature and grants
select function_returns('public', 'notification_targets', array['text'], 'setof record', 'same signature');
select ok(not has_function_privilege('authenticated', 'public.notification_targets(text)', 'EXECUTE'), 'clients cannot list targets');
select ok(not has_function_privilege('anon', 'public.notification_targets(text)', 'EXECUTE'), 'nor anon');
select ok(has_function_privilege('service_role', 'public.notification_targets(text)', 'EXECUTE'), 'the cron can');

select * from finish();
rollback;
