-- In-app feedback (bugs and ideas). Users submit through submit_feedback (security definer,
-- rate limited); they can read only their own rows. Status changes use the service role.
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('bug', 'idea')),
  body text not null check (char_length(btrim(body)) between 10 and 2000),
  status text not null default 'nuevo' check (status in ('nuevo', 'visto', 'hecho', 'descartado')),
  client text check (client in ('native', 'browser')),
  release text check (char_length(release) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index feedback_user_created_idx on public.feedback (user_id, created_at desc);

alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
grant select on public.feedback to authenticated;
grant all on public.feedback to service_role;
create policy feedback_read_own on public.feedback
  for select to authenticated using (user_id = (select auth.uid()));

create function public.submit_feedback(p_kind text, p_body text, p_client text, p_release text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated';
  end if;
  perform pg_advisory_xact_lock(hashtext(v_user::text));
  if (select count(*) from public.feedback f
        where f.user_id = v_user and f.created_at > now() - interval '24 hours') >= 10 then
    raise exception 'feedback_rate_limited';
  end if;
  insert into public.feedback (user_id, kind, body, client, release)
    values (v_user, p_kind, btrim(p_body), p_client, p_release)
    returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.submit_feedback(text, text, text, text) from public, anon;
grant execute on function public.submit_feedback(text, text, text, text) to authenticated;
