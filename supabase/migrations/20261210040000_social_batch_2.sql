-- Social batch 2.
--  1. checkin_reactions: one emoji (🔥 💪 👏 ❤️) per user per check-in, visible to whoever can see the
--     check-in (its owner and accepted friends when the habit is not private: the checkins RLS, read
--     through the policy's subquery). Written through react_to_checkin(), which also stores the owner's
--     checkin_reaction notification at most once per reactor and check-in (partial unique index on
--     notifications), never for your own check-in. profiles.notify_social (default true) is the
--     opt-out of social pushes: with it off the row is stored already pushed (in-app only).
-- Idempotent: safe to run twice.
begin;

-- ============================================================ social pushes opt-out
alter table public.profiles add column if not exists notify_social boolean not null default true;
grant update (notify_social) on public.profiles to authenticated;

-- ============================================================ 1. reactions
create table if not exists public.checkin_reactions (
  checkin_id uuid not null references public.checkins (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (emoji in ('🔥', '💪', '👏', '❤️')),
  created_at timestamptz not null default now(),
  primary key (checkin_id, user_id)
);
create index if not exists checkin_reactions_user_idx on public.checkin_reactions (user_id);
alter table public.checkin_reactions enable row level security;
revoke all on public.checkin_reactions from public, anon, authenticated;
grant select, insert, delete on public.checkin_reactions to authenticated;
grant update (emoji) on public.checkin_reactions to authenticated;
grant select, insert, update, delete on public.checkin_reactions to service_role;

drop policy if exists checkin_reactions_select on public.checkin_reactions;
create policy checkin_reactions_select on public.checkin_reactions
  for select to authenticated
  -- the checkins RLS applies inside: owner, or a friend when the habit is not private
  using (exists (select 1 from public.checkins c where c.id = checkin_id));
drop policy if exists checkin_reactions_insert on public.checkin_reactions;
create policy checkin_reactions_insert on public.checkin_reactions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.checkins c where c.id = checkin_id));
drop policy if exists checkin_reactions_update on public.checkin_reactions;
create policy checkin_reactions_update on public.checkin_reactions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.checkins c where c.id = checkin_id));
drop policy if exists checkin_reactions_delete on public.checkin_reactions;
create policy checkin_reactions_delete on public.checkin_reactions
  for delete to authenticated
  using (user_id = (select auth.uid()));

drop trigger if exists checkin_reactions_forbid_deleted_actor on public.checkin_reactions;
create trigger checkin_reactions_forbid_deleted_actor before insert or update or delete on public.checkin_reactions
  for each statement execute function public.forbid_deleted_actor();

-- at most one reaction notification per reactor and check-in, whatever they toggle afterwards
create unique index if not exists notifications_checkin_reaction_once
  on public.notifications (user_id, (payload ->> 'checkin_id'), (payload ->> 'from_id'))
  where type = 'checkin_reaction';

-- Sets (or with a null emoji removes) the caller's reaction. Returns the stored emoji (null when removed).
create or replace function public.react_to_checkin(p_checkin uuid, p_emoji text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_owner uuid;
  v_habit text;
  v_visibility text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_emoji is not null and p_emoji not in ('🔥', '💪', '👏', '❤️') then
    raise exception 'invalid_emoji';
  end if;
  select c.user_id, h.name, h.visibility into v_owner, v_habit, v_visibility
  from public.checkins c
  join public.habits h on h.id = c.habit_id
  join public.profiles p on p.id = c.user_id and p.deleted_at is null
  where c.id = p_checkin;
  if not found or not (v_owner = v_uid or (v_visibility <> 'private' and public.is_friend(v_uid, v_owner))) then
    raise exception 'checkin_not_found';
  end if;

  if p_emoji is null then
    delete from public.checkin_reactions where checkin_id = p_checkin and user_id = v_uid;
    return null;
  end if;

  insert into public.checkin_reactions (checkin_id, user_id, emoji)
  values (p_checkin, v_uid, p_emoji)
  on conflict (checkin_id, user_id) do update set emoji = excluded.emoji;

  if v_owner <> v_uid then
    insert into public.notifications (user_id, type, payload, pushed_at)
    select v_owner, 'checkin_reaction',
      pg_catalog.jsonb_build_object(
        'from_id', me.id, 'from_username', me.username::text, 'from_name', me.display_name,
        'checkin_id', p_checkin, 'habit_name', v_habit, 'emoji', p_emoji),
      case when owner.notify_social then null else pg_catalog.now() end
    from public.profiles me, public.profiles owner
    where me.id = v_uid and owner.id = v_owner
    on conflict (user_id, (payload ->> 'checkin_id'), (payload ->> 'from_id')) where type = 'checkin_reaction' do nothing;
  end if;
  return p_emoji;
end;
$$;
revoke execute on function public.react_to_checkin(uuid, text) from public, anon;
grant execute on function public.react_to_checkin(uuid, text) to authenticated;

-- The reactions of a page of check-ins with each reactor's name, in one read (the feed batches it).
-- SECURITY INVOKER: the reactions RLS decides what comes back.
create or replace function public.checkin_reactions_for(p_checkins uuid[])
returns table (checkin_id uuid, user_id uuid, emoji text, display_name text)
language sql
stable
security invoker
set search_path = ''
as $$
  select r.checkin_id, r.user_id, r.emoji, pp.display_name
  from public.checkin_reactions r
  left join public.public_profiles pp on pp.id = r.user_id
  where r.checkin_id = any (p_checkins)
  order by r.created_at, r.user_id
  limit 2000;
$$;
revoke execute on function public.checkin_reactions_for(uuid[]) from public, anon;
grant execute on function public.checkin_reactions_for(uuid[]) to authenticated;

commit;
