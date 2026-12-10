begin;
-- accept_invite writes the invite_joined notification itself, inside the same locked transaction,
-- and only when the inviter<->joiner friendship actually becomes accepted. Rolled back.
truncate public.profiles cascade;
delete from auth.users where email like '%@example.com';
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id) values
  ('e2000000-0000-0000-0000-000000000001'),
  ('e2000000-0000-0000-0000-000000000002'),
  ('e2000000-0000-0000-0000-000000000003'),
  ('e2000000-0000-0000-0000-000000000004');
insert into public.profiles (id, username, first_name, last_name, birth_date, terms_accepted_at, timezone) values
  ('e2000000-0000-0000-0000-000000000001', 'inviter_i', 'I', 'One',   '1990-01-01', now(), 'America/Santiago'),
  ('e2000000-0000-0000-0000-000000000002', 'joiner_j',  'J', 'Two',   '1990-01-01', now(), 'America/Santiago'),
  ('e2000000-0000-0000-0000-000000000003', 'other_o',   'O', 'Three', '1990-01-01', now(), 'America/Santiago'),
  ('e2000000-0000-0000-0000-000000000004', 'pending_p', 'P', 'Four',  '1990-01-01', now(), 'America/Santiago');
insert into public.invites (code, inviter_id, expires_at) values ('qa-invite-1', 'e2000000-0000-0000-0000-000000000001', now() + interval '7 days');
-- 04 already sent the inviter a request: accepting the invite turns it accepted
insert into public.friendships (requester_id, addressee_id, status) values
  ('e2000000-0000-0000-0000-000000000004', 'e2000000-0000-0000-0000-000000000001', 'pending');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e2000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select is(public.accept_invite('qa-invite-1'), 'e2000000-0000-0000-0000-000000000001'::uuid, 'the joiner accepts');
reset role;
select is(
  (select count(*)::int from public.notifications where user_id = 'e2000000-0000-0000-0000-000000000001' and type = 'invite_joined'),
  1, 'the inviter gets one invite_joined');
select is(
  (select payload from public.notifications where user_id = 'e2000000-0000-0000-0000-000000000001' and type = 'invite_joined'),
  '{"from_id": "e2000000-0000-0000-0000-000000000002", "from_name": "J Two", "from_username": "joiner_j"}'::jsonb,
  'the payload names the joiner');

-- an unrelated friendship appears in between: it changes nothing for this pair
insert into public.friendships (requester_id, addressee_id, status) values
  ('e2000000-0000-0000-0000-000000000003', 'e2000000-0000-0000-0000-000000000002', 'accepted');

-- a second submit (double tap, retry) of the same invite: already friends, nothing new
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e2000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select lives_ok($$ select public.accept_invite('qa-invite-1') $$, 'accepting again still succeeds');
reset role;
select is(
  (select count(*)::int from public.notifications where user_id = 'e2000000-0000-0000-0000-000000000001' and type = 'invite_joined'),
  1, 'no second invite_joined');

-- a pending request between them becomes accepted: that is a new friendship, so it notifies
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e2000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select lives_ok($$ select public.accept_invite('qa-invite-1') $$, 'the pending requester joins through the invite');
reset role;
select is(
  (select count(*)::int from public.notifications
   where user_id = 'e2000000-0000-0000-0000-000000000001' and type = 'invite_joined'
     and payload ->> 'from_id' = 'e2000000-0000-0000-0000-000000000004'),
  1, 'pending -> accepted notifies once');

select * from finish();
rollback;
