-- Owner-gifted Kizuna Plus. Separate from subscription_entitlements so Play RTDN/verify
-- (which upsert that table) can never overwrite or remove a gift.
create table public.plus_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  reason text not null check (length(reason) between 1 and 120),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index plus_grants_user_expires_idx on public.plus_grants (user_id, expires_at);

alter table public.plus_grants enable row level security;
revoke all on public.plus_grants from anon, authenticated;
grant select on public.plus_grants to authenticated;
grant all on public.plus_grants to service_role;
create policy plus_grants_read_own on public.plus_grants
  for select to authenticated using (user_id = (select auth.uid()));

-- Usage (service role / SQL editor): select public.grant_plus('some_username', 3, 'beta tester');
create function public.grant_plus(p_username text, p_months int, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_start timestamptz;
  v_id uuid;
begin
  if p_months is null or p_months < 1 or p_months > 36 then
    raise exception 'months must be between 1 and 36';
  end if;
  select p.id into v_user from public.profiles p
    where p.username operator(extensions.=) lower(p_username)::extensions.citext and p.deleted_at is null;
  if v_user is null then
    raise exception 'user not found: %', p_username;
  end if;
  select greatest(now(), coalesce(max(g.expires_at), now())) into v_start
    from public.plus_grants g
    where g.user_id = v_user and g.revoked_at is null and g.expires_at > now();
  insert into public.plus_grants (user_id, expires_at, reason)
    values (v_user, v_start + make_interval(months => p_months), p_reason)
    returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.grant_plus(text, int, text) from public, anon, authenticated;
grant execute on function public.grant_plus(text, int, text) to service_role;

create function public.revoke_plus_grant(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.plus_grants set revoked_at = now() where id = p_id and revoked_at is null;
$$;
revoke execute on function public.revoke_plus_grant(uuid) from public, anon, authenticated;
grant execute on function public.revoke_plus_grant(uuid) to service_role;
