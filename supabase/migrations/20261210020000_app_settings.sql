-- Owner-controlled app settings: an announcement banner, maintenance mode, closing sign-ups and the
-- minimum Android app version. One row (id = true). The table is service-role only; everybody reads
-- the public fields through get_app_settings(). Writes come from the admin server action, audited as
-- admin_actions.action = 'update_settings'.
-- Closed sign-ups are also enforced here: a BEFORE INSERT trigger on auth.users refuses new accounts
-- (covers a direct GoTrue sign-up that skips the web action). No row = open (fail open).

begin;

create table public.app_settings (
  id boolean primary key default true check (id),
  announcement_text text check (announcement_text is null or char_length(announcement_text) between 1 and 200),
  announcement_tone text not null default 'info' check (announcement_tone in ('info', 'warning')),
  announcement_active boolean not null default false,
  maintenance boolean not null default false,
  maintenance_message text check (maintenance_message is null or char_length(maintenance_message) between 1 and 200),
  signups_open boolean not null default true,
  min_android_version text check (min_android_version is null or min_android_version ~ '^\d{1,4}\.\d{1,4}\.\d{1,4}$'),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint app_settings_announcement_needs_text check (not announcement_active or announcement_text is not null)
);

alter table public.app_settings enable row level security; -- no policies: service role only
revoke all on public.app_settings from public, anon, authenticated;
grant all on public.app_settings to service_role;

insert into public.app_settings (id) values (true);

create function public.get_app_settings()
returns table (
  announcement_text text,
  announcement_tone text,
  announcement_active boolean,
  maintenance boolean,
  maintenance_message text,
  signups_open boolean,
  min_android_version text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.announcement_text, s.announcement_tone, s.announcement_active, s.maintenance,
    s.maintenance_message, s.signups_open, s.min_android_version
  from public.app_settings s
  where s.id;
$$;
revoke execute on function public.get_app_settings() from public;
grant execute on function public.get_app_settings() to anon, authenticated, service_role;

create function public.guard_signups_open()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.app_settings s where s.id and not s.signups_open) then
    raise exception 'signups_closed';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_signups_open() from public, anon, authenticated;

create trigger guard_signups_open
  before insert on auth.users
  for each row execute function public.guard_signups_open();

alter table public.admin_actions drop constraint admin_actions_action_check;
alter table public.admin_actions add constraint admin_actions_action_check
  check (action in ('grant_plus', 'revoke_plus', 'suspend', 'unsuspend', 'delete_habit', 'update_settings'));

commit;
