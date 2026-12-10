begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select has_column('public', 'feedback', 'resolved_at', 'feedback has resolved_at');
select col_is_null('public', 'feedback', 'resolved_at', 'resolved_at is nullable');
select has_column('public', 'feedback', 'resolved_by', 'feedback has resolved_by');
select col_is_null('public', 'feedback', 'resolved_by', 'resolved_by is nullable');
select ok(not has_column_privilege('authenticated', 'public.feedback', 'resolved_at', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.feedback', 'resolved_by', 'UPDATE'),
  'clients cannot write the resolved columns');

insert into auth.users (id) values
  ('fc000000-0000-0000-0000-000000000001'),
  ('fc000000-0000-0000-0000-000000000002');
insert into public.feedback (id, user_id, kind, body, resolved_at, resolved_by) values
  ('fc000000-0000-0000-0000-0000000000a1', 'fc000000-0000-0000-0000-000000000001', 'bug', 'a long enough body', now(), 'fc000000-0000-0000-0000-000000000002');

select is((select resolved_by from public.feedback where id = 'fc000000-0000-0000-0000-0000000000a1'),
  'fc000000-0000-0000-0000-000000000002'::uuid, 'resolved_by stores the admin who solved it');

delete from auth.users where id = 'fc000000-0000-0000-0000-000000000002';
select ok((select resolved_by is null and resolved_at is not null from public.feedback where id = 'fc000000-0000-0000-0000-0000000000a1'),
  'deleting the resolver keeps the report solved and nulls resolved_by');

select * from finish();
rollback;
