-- Admin can hide/show an account from friend search (profiles.discoverable): audit action.
begin;

alter table public.admin_actions drop constraint admin_actions_action_check;
alter table public.admin_actions add constraint admin_actions_action_check
  check (action in ('grant_plus', 'revoke_plus', 'suspend', 'unsuspend', 'delete_habit', 'update_settings', 'set_discoverable'));

commit;
