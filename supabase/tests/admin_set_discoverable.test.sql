begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email) values ('d1500000-0000-0000-0000-000000000001', 'disc-adm@example.com');

select lives_ok($$ insert into public.admin_actions (admin_id, target_user_id, action, detail) values ('d1500000-0000-0000-0000-000000000001', 'd1500000-0000-0000-0000-000000000001', 'set_discoverable', 'oculta') $$, 'admin_actions accepts set_discoverable (oculta)');
select lives_ok($$ insert into public.admin_actions (admin_id, target_user_id, action, detail) values ('d1500000-0000-0000-0000-000000000001', 'd1500000-0000-0000-0000-000000000001', 'set_discoverable', 'visible') $$, 'admin_actions accepts set_discoverable (visible)');
select lives_ok($$ insert into public.admin_actions (admin_id, target_user_id, action) values ('d1500000-0000-0000-0000-000000000001', 'd1500000-0000-0000-0000-000000000001', 'update_settings') $$, 'existing actions still accepted');
select throws_ok($$ insert into public.admin_actions (admin_id, target_user_id, action) values ('d1500000-0000-0000-0000-000000000001', 'd1500000-0000-0000-0000-000000000001', 'nope') $$, '23514', null, 'unknown action still refused');
select is((select count(*)::int from public.admin_actions where action = 'set_discoverable'), 2, 'both rows stored');

select * from finish();
rollback;
