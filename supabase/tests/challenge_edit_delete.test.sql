begin;
-- supabase/seed.sql loads local test users; these tests build their own fixtures inside
-- this transaction, so clear the seed first (rolled back at the end).
truncate public.profiles cascade;
delete from auth.users where email like '%@example.com';
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id) values
  ('e1000000-0000-0000-0000-000000000001'),
  ('e1000000-0000-0000-0000-000000000002');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('e1000000-0000-0000-0000-000000000001', 'edit_a', 'Ada', 'Test', '1990-01-01', now(), 'America/Santiago'),
  ('e1000000-0000-0000-0000-000000000002', 'edit_b', 'Beto', 'Test', '1990-01-01', now(), 'America/Santiago');
insert into public.habits (id, user_id, name, icon, frequency_type, requires_photo, visibility) values
  ('e2000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000001', 'Leer', 'book', 'daily', false, 'friends'),
  ('e2000000-0000-0000-0000-000000000002', 'e1000000-0000-0000-0000-000000000001', 'Caminar', 'run', 'daily', false, 'friends'),
  ('e2000000-0000-0000-0000-000000000011', 'e1000000-0000-0000-0000-000000000002', 'Leer B', 'book', 'daily', false, 'friends'),
  ('e2000000-0000-0000-0000-000000000012', 'e1000000-0000-0000-0000-000000000002', 'Correr B', 'run', 'daily', false, 'friends');

insert into public.challenges (
  id, creator_id, rival_id, creator_habit_id, rival_habit_id, frequency_type, target_per_week,
  requires_photo, weeks, fine_amount, timezone, status, starts_on
) values (
  'e3000000-0000-0000-0000-000000000001',
  'e1000000-0000-0000-0000-000000000001',
  'e1000000-0000-0000-0000-000000000002',
  'e2000000-0000-0000-0000-000000000001',
  'e2000000-0000-0000-0000-000000000011',
  'weekly', 3, false, 8, 4500, 'America/Santiago', 'active',
  (now() at time zone 'America/Santiago')::date - 30
);
insert into public.challenge_items (
  challenge_id, position, creator_habit_id, rival_habit_id, target_per_week, requires_photo,
  status, proposed_by, starts_on
) values (
  'e3000000-0000-0000-0000-000000000001', 2,
  'e2000000-0000-0000-0000-000000000002',
  'e2000000-0000-0000-0000-000000000012',
  2, false, 'active', 'e1000000-0000-0000-0000-000000000001',
  (now() at time zone 'America/Santiago')::date - 30
);
insert into public.debts (challenge_id, period_start, debtor_id, creditor_id, amount) values
  ('e3000000-0000-0000-0000-000000000001', (now() at time zone 'America/Santiago')::date - 30,
   'e1000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000002', 5000);
select ok(
  not has_function_privilege('anon', 'public.update_challenge(uuid, text, integer, integer, text, integer)', 'EXECUTE'),
  'anon cannot edit a challenge'
);
select ok(
  has_function_privilege('authenticated', 'public.update_challenge(uuid, text, integer, integer, text, integer)', 'EXECUTE'),
  'a signed-in creator can edit'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select throws_ok(
  $$ select public.update_challenge('e3000000-0000-0000-0000-000000000001', 'weekly', 8, 9000, '', 5) $$,
  'P0001', 'challenge_not_editable', 'the rival cannot edit'
);

select set_config('request.jwt.claims', '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select lives_ok(
  $$ select public.update_challenge('e3000000-0000-0000-0000-000000000001', 'weekly', 8, 9000, '', 5) $$,
  'the creator changes the fine and the weekly target'
);

reset role;
select is(
  (select fine_amount from public.challenges where id = 'e3000000-0000-0000-0000-000000000001'),
  9000,
  'the new fine is stored'
);
select is(
  (select count(*)::int from public.challenge_items
    where challenge_id = 'e3000000-0000-0000-0000-000000000001'
      and status = 'active' and target_per_week is distinct from 5),
  0,
  'every live sub-reto takes the new target'
);
select is(
  (select amount from public.debts where challenge_id = 'e3000000-0000-0000-0000-000000000001'),
  5000,
  'a debt already written keeps its amount'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select throws_ok(
  $$ select public.update_challenge('e3000000-0000-0000-0000-000000000001', 'weekly', 2, 9000, '', 5) $$,
  'P0001', 'weeks_too_short', 'duration cannot shrink below weeks already lived'
);

reset role;
insert into public.challenge_periods (challenge_id, period_start, period_end) values
  ('e3000000-0000-0000-0000-000000000001',
   (now() at time zone 'America/Santiago')::date - 30,
   (now() at time zone 'America/Santiago')::date - 24);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select throws_ok(
  $$ select public.update_challenge('e3000000-0000-0000-0000-000000000001', 'daily', 8, 9000, '', null) $$,
  'P0001', 'frequency_locked', 'a closed period keeps daily or weekly as it was'
);
select lives_ok(
  $$ select public.delete_challenge('e3000000-0000-0000-0000-000000000001') $$,
  'an active challenge deletes with an unpaid debt'
);

reset role;
select is_empty(
  $$ select 1 from public.challenges where id = 'e3000000-0000-0000-0000-000000000001' $$,
  'the challenge is gone'
);
select is_empty(
  $$ select 1 from public.debts where challenge_id = 'e3000000-0000-0000-0000-000000000001' $$,
  'its unpaid debt goes with it'
);
select is_empty(
  $$ select 1 from public.challenge_items where challenge_id = 'e3000000-0000-0000-0000-000000000001' $$,
  'its sub-retos go with it'
);

insert into public.challenges (
  id, creator_id, rival_id, creator_habit_id, frequency_type, target_per_week, requires_photo, weeks, fine_amount, timezone
) values (
  'e3000000-0000-0000-0000-000000000002',
  'e1000000-0000-0000-0000-000000000001',
  'e1000000-0000-0000-0000-000000000002',
  'e2000000-0000-0000-0000-000000000001',
  'weekly', 3, false, 4, 1000, 'America/Santiago'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select throws_ok(
  $$ select public.delete_challenge('e3000000-0000-0000-0000-000000000002') $$,
  'P0001', 'challenge_not_deletable', 'the rival cannot delete a proposal'
);
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select lives_ok(
  $$ select public.delete_challenge('e3000000-0000-0000-0000-000000000002') $$,
  'the creator deletes a proposal'
);

select * from finish();
rollback;
