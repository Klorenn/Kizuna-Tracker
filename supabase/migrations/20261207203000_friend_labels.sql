-- How you see an accepted friend. Only you can read or change your label.
-- A missing row means Amigo. The other person does not see it.

create table public.friend_labels (
  user_id uuid not null references public.profiles (id) on delete cascade,
  friend_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  primary key (user_id, friend_id),
  constraint friend_labels_not_self check (user_id <> friend_id),
  constraint friend_labels_kind check (kind in ('pareja', 'familiar', 'compañero'))
);

alter table public.friend_labels enable row level security;
revoke all on public.friend_labels from public, anon, authenticated;
grant select, insert, update, delete on public.friend_labels to authenticated;

create policy friend_labels_owner on public.friend_labels
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and (
          (f.requester_id = (select auth.uid()) and f.addressee_id = friend_id)
          or (f.addressee_id = (select auth.uid()) and f.requester_id = friend_id)
        )
    )
  );

create trigger friend_labels_forbid_deleted_actor
  before insert or update or delete on public.friend_labels
  for each statement execute function public.forbid_deleted_actor();

create function public.friend_labels_drop_pair()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.friend_labels
  where (user_id = old.requester_id and friend_id = old.addressee_id)
     or (user_id = old.addressee_id and friend_id = old.requester_id);
  return old;
end;
$$;

revoke all on function public.friend_labels_drop_pair() from public, anon, authenticated;

create trigger friendships_drop_labels
  after delete on public.friendships
  for each row execute function public.friend_labels_drop_pair();
