-- Task 12: group photo O/X votes. Additive after already-applied 20261219180000.
-- 20261218193000 would sort before those files, so local migration up would skip it.
-- Do not rewrite earlier applied files. Hosted is not migrated here.
-- Photo retos count only when O votes reach approvals_needed. Clients never write votes.
-- Marca photo and approvals keep date history in group_reto_photo_rules so last week's
-- wall, votes, board, close, and proof stay on that week's rule after apply.

-- ================================================================== 1. table
create table public.group_photo_votes (
  checkin_id uuid not null references public.checkins (id) on delete cascade,
  voter_id uuid not null references public.profiles (id),
  vote text not null constraint group_photo_votes_vote_check check (vote in ('o', 'x')),
  created_at timestamptz not null default now(),
  primary key (checkin_id, voter_id)
);
create index group_photo_votes_voter_idx on public.group_photo_votes (voter_id);
alter table public.group_photo_votes enable row level security;
revoke all on public.group_photo_votes from public, anon, authenticated;

update public.group_retos
set approvals_needed = 1
where requires_photo
  and (approvals_needed is null or approvals_needed < 1 or approvals_needed > 10);

create table if not exists public.group_reto_photo_rules (
  reto_id uuid not null references public.group_retos (id),
  effective_from date not null,
  requires_photo boolean not null,
  approvals_needed integer not null,
  primary key (reto_id, effective_from),
  constraint group_reto_photo_rules_approvals_check check (approvals_needed between 1 and 10)
);
alter table public.group_reto_photo_rules enable row level security;
revoke all on public.group_reto_photo_rules from public, anon, authenticated;

insert into public.group_reto_photo_rules (reto_id, effective_from, requires_photo, approvals_needed)
select r.id, date '1970-01-01', r.requires_photo, greatest(1, least(10, coalesce(r.approvals_needed, 1)))
from public.group_retos r
where r.kind = 'marca'
on conflict (reto_id, effective_from) do nothing;

-- ================================================================== 2. helpers
create or replace function public.groups_photo_o_count(p_checkin_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select pg_catalog.count(*)::int
  from public.group_photo_votes v
  where v.checkin_id = p_checkin_id and v.vote = 'o';
$$;

create or replace function public.groups_photo_x_count(p_checkin_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select pg_catalog.count(*)::int
  from public.group_photo_votes v
  where v.checkin_id = p_checkin_id and v.vote = 'x';
$$;

create or replace function public.groups_reto_photo_rules_ins()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'marca' then
    insert into public.group_reto_photo_rules (reto_id, effective_from, requires_photo, approvals_needed)
    values (new.id, date '1970-01-01', new.requires_photo, greatest(1, least(10, coalesce(new.approvals_needed, 1))))
    on conflict (reto_id, effective_from) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists group_retos_photo_rules_ins on public.group_retos;
create trigger group_retos_photo_rules_ins
  after insert on public.group_retos
  for each row execute function public.groups_reto_photo_rules_ins();

revoke execute on function public.groups_reto_photo_rules_ins() from public, anon, authenticated;

create or replace function public.groups_reto_photo_needed(r public.group_retos, p_day date)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case
    when r.kind <> 'marca' then false
    when r.next_effective_from is not null and r.next_effective_from <= p_day
      then coalesce(r.next_requires_photo, r.requires_photo)
    else coalesce(
      (select h.requires_photo
         from public.group_reto_photo_rules h
        where h.reto_id = r.id and h.effective_from <= p_day
        order by h.effective_from desc
        limit 1),
      r.requires_photo)
  end;
$$;

create or replace function public.groups_reto_approvals(r public.group_retos, p_day date)
returns integer
language sql
stable
set search_path = ''
as $$
  select case
    when r.kind <> 'marca' then r.approvals_needed
    when r.next_effective_from is not null and r.next_effective_from <= p_day
      then coalesce(r.next_approvals_needed, r.approvals_needed)
    else coalesce(
      (select h.approvals_needed
         from public.group_reto_photo_rules h
        where h.reto_id = r.id and h.effective_from <= p_day
        order by h.effective_from desc
        limit 1),
      r.approvals_needed)
  end;
$$;

create or replace function public.groups_marca_checkin_counts(
  p_checkin public.checkins,
  p_photo boolean,
  p_approvals integer
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case
    when not p_photo then p_checkin.rejected_at is null
    else p_checkin.photo_path is not null
         and public.groups_photo_o_count(p_checkin.id) >= p_approvals
  end;
$$;

revoke execute on function
  public.groups_photo_o_count(uuid),
  public.groups_photo_x_count(uuid),
  public.groups_reto_photo_needed(public.group_retos, date),
  public.groups_reto_approvals(public.group_retos, date),
  public.groups_marca_checkin_counts(public.checkins, boolean, integer)
  from public, anon, authenticated;

-- ================================================================== 3. vote
create or replace function public.vote_group_photo(p_group_id uuid, p_checkin_id uuid, p_vote text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.groups_actor();
  g public.groups;
  k public.checkins;
  r public.group_retos;
  v_owner uuid;
  v_reto uuid;
  v_photo boolean;
  v_wk date;
begin
  if p_vote is null or p_vote not in ('o', 'x') then
    raise exception 'invalid_vote';
  end if;
  if public.groups_member_role(v_uid, p_group_id) is null then
    raise exception 'group_not_found';
  end if;
  perform 1 from public.profiles p where p.id = v_uid and p.deleted_at is null for no key update;
  select x.* into g from public.groups x where x.id = p_group_id for update;
  if public.groups_member_role(v_uid, p_group_id) is null then
    raise exception 'group_not_found';
  end if;
  if g.archived_at is not null then
    raise exception 'group_archived';
  end if;

  select c.* into k
  from public.checkins c
  where c.id = p_checkin_id
  for update;
  if not found or k.photo_path is null then
    raise exception 'checkin_not_found';
  end if;

  select m.user_id, rr.id into v_owner, v_reto
  from public.group_members m
  join public.group_member_retos l on l.member_id = m.id and l.habit_id = k.habit_id and l.habit_id is not null
  join public.group_retos rr on rr.id = l.reto_id and rr.group_id = g.id and rr.kind = 'marca'
  where m.group_id = g.id and m.user_id = k.user_id and m.left_at is null
    and k.local_date >= m.joined_on
    and public.groups_reto_live(rr.archived_at);
  if v_owner is null then
    raise exception 'checkin_not_found';
  end if;
  select x.* into r from public.group_retos x where x.id = v_reto;

  v_photo := public.groups_reto_photo_needed(r, k.local_date);
  if not v_photo then
    raise exception 'no_photo_rule';
  end if;
  if v_owner = v_uid then
    raise exception 'cannot_vote_own';
  end if;
  if k.created_at + interval '24 hours' <= pg_catalog.now() then
    raise exception 'vote_closed';
  end if;
  v_wk := public.groups_week_start(k.local_date);
  if exists (select 1 from public.group_weeks w where w.group_id = g.id and w.week_start = v_wk) then
    raise exception 'vote_closed';
  end if;

  insert into public.group_photo_votes (checkin_id, voter_id, vote)
  values (k.id, v_uid, p_vote)
  on conflict (checkin_id, voter_id) do update set vote = excluded.vote;
end;
$$;

revoke execute on function public.vote_group_photo(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.vote_group_photo(uuid, uuid, text) to authenticated;

-- ================================================================== 4. board
create or replace function public.group_board(p_group_id uuid)
returns table (
  user_id uuid, username text, display_name text, avatar_path text, avatar_preset smallint,
  role text, joined_on date, counts boolean, done numeric, target numeric,
  reto_id uuid, kind text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := public.groups_actor();
begin
  if public.groups_member_role(v_uid, p_group_id) is null then
    raise exception 'group_not_found';
  end if;
  return query
  select m.user_id, p.username::text, p.display_name, p.avatar_path, p.avatar_preset,
         m.role, m.joined_on, (m.counts_from <= public.groups_week_start(w.ldate)),
         case
           when r.kind = 'marca' then (
             select pg_catalog.count(*)::numeric from public.checkins c
             join public.habits h on h.id = c.habit_id and h.visibility <> 'private'
             where c.habit_id = l.habit_id and c.local_date between public.groups_week_start(w.ldate) and public.groups_week_start(w.ldate) + 6
               and c.local_date >= m.joined_on
               and public.groups_marca_checkin_counts(
                     c,
                     public.groups_reto_photo_needed(r, c.local_date),
                     public.groups_reto_approvals(r, c.local_date))
               and (g.archived_at is null or (c.created_at <= g.archived_at and c.local_date <= w.ldate))
           )
           else (
             select coalesce(pg_catalog.sum(e.amount), 0) from public.quantity_entries e
             join public.habits h on h.id = e.habit_id and h.visibility <> 'private'
             where e.habit_id = l.habit_id
               and e.local_date = (pg_catalog.now() at time zone p.timezone)::date
               and e.local_date >= m.joined_on
               and (g.archived_at is null or e.local_date <= w.ldate)
           )
         end,
         case when r.next_effective_from is not null and r.next_effective_from <= w.ldate
              then case when r.kind = 'marca' then r.next_target_per_week else r.next_quantity_target end
              else case when r.kind = 'marca' then r.target_per_week else r.quantity_target end
         end,
         r.id, r.kind
  from public.groups g
  cross join lateral (
    select (coalesce(g.archived_at, pg_catalog.now()) at time zone g.timezone)::date as ldate
  ) w
  join public.group_members m on m.group_id = g.id and m.left_at is null
  join public.profiles p on p.id = m.user_id
  join public.group_retos r on r.group_id = g.id and (
    public.groups_reto_live(r.archived_at)
    or (g.archived_at is not null and (r.archived_at is null or r.archived_at > g.archived_at))
  )
  join public.group_member_retos l on l.member_id = m.id and l.reto_id = r.id
    and l.habit_id is not null
    and (l.is_live or g.archived_at is not null)
  where g.id = p_group_id
  order by r.sort_order, r.created_at, r.id, 9 desc, p.username::text, m.user_id;
end;
$$;

revoke execute on function public.group_board(uuid) from public, anon, authenticated;
grant execute on function public.group_board(uuid) to authenticated;

-- ================================================================== 5. wall
drop function if exists public.group_wall(uuid, timestamptz, uuid, integer);
create function public.group_wall(
  p_group_id uuid, p_before timestamptz default null, p_before_id uuid default null, p_limit integer default 20
)
returns table (
  checkin_id uuid, user_id uuid, username text, display_name text, avatar_path text, avatar_preset smallint,
  local_date date, photo_path text, created_at timestamptz,
  reto_id uuid, kind text, amount numeric, unit text,
  o_count integer, x_count integer, my_vote text, approvals_needed integer, photo_counts boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := public.groups_actor();
  v_limit integer := greatest(1, least(50, coalesce(p_limit, 20)));
begin
  if public.groups_member_role(v_uid, p_group_id) is null then
    raise exception 'group_not_found';
  end if;
  return query
  with g as (
    select x.* from public.groups x where x.id = p_group_id
  ),
  marca as (
    select c.id as checkin_id, m.user_id, p.username::text as username, p.display_name, p.avatar_path, p.avatar_preset,
           c.local_date, c.photo_path, c.created_at, r.id as reto_id, r.kind, null::numeric as amount, null::text as unit,
           public.groups_photo_o_count(c.id) as o_count,
           public.groups_photo_x_count(c.id) as x_count,
           (select v.vote from public.group_photo_votes v where v.checkin_id = c.id and v.voter_id = v_uid) as my_vote,
           public.groups_reto_approvals(r, c.local_date) as approvals_needed,
           public.groups_marca_checkin_counts(
             c,
             public.groups_reto_photo_needed(r, c.local_date),
             public.groups_reto_approvals(r, c.local_date)
           ) as photo_counts
    from g
    join public.group_members m on m.group_id = g.id and m.left_at is null
    join public.group_retos r on r.group_id = g.id and r.kind = 'marca' and (
      public.groups_reto_live(r.archived_at)
      or (g.archived_at is not null and (r.archived_at is null or r.archived_at > g.archived_at))
    )
    join public.group_member_retos l on l.member_id = m.id and l.reto_id = r.id and l.habit_id is not null
    join public.habits hb on hb.id = l.habit_id and hb.visibility <> 'private'
    join public.profiles p on p.id = m.user_id
    join public.checkins c on c.habit_id = l.habit_id and c.local_date >= m.joined_on
      and (c.rejected_at is null or public.groups_reto_photo_needed(r, c.local_date))
      and (g.archived_at is null
           or (c.created_at <= g.archived_at and c.local_date <= (g.archived_at at time zone g.timezone)::date))
  ),
  cantidad as (
    select (pg_catalog.md5(m.id::text || r.id::text || d.local_date::text))::uuid as checkin_id,
           m.user_id, p.username::text, p.display_name, p.avatar_path, p.avatar_preset,
           d.local_date, null::text as photo_path, d.created_at, r.id, r.kind, d.amount,
           case when r.next_effective_from is not null and r.next_effective_from <= (coalesce(g.archived_at, pg_catalog.now()) at time zone g.timezone)::date
                then r.next_quantity_unit else r.quantity_unit end,
           0, 0, null::text, null::integer, true
    from g
    join public.group_members m on m.group_id = g.id and m.left_at is null
    join public.group_retos r on r.group_id = g.id and r.kind = 'cantidad' and (
      public.groups_reto_live(r.archived_at)
      or (g.archived_at is not null and (r.archived_at is null or r.archived_at > g.archived_at))
    )
    join public.group_member_retos l on l.member_id = m.id and l.reto_id = r.id and l.habit_id is not null
    join public.habits hb on hb.id = l.habit_id and hb.visibility <> 'private'
    join public.profiles p on p.id = m.user_id
    join lateral (
      select e.local_date, pg_catalog.sum(e.amount) as amount, pg_catalog.max(e.created_at) as created_at
      from public.quantity_entries e
      where e.habit_id = l.habit_id and e.local_date >= m.joined_on
        and (g.archived_at is null or e.local_date <= (g.archived_at at time zone g.timezone)::date)
      group by e.local_date
      having pg_catalog.sum(e.amount) >= public.groups_cantidad_target_on(r, e.local_date)
    ) d on true
  ),
  all_rows as (
    select * from marca
    union all
    select * from cantidad
  )
  select a.checkin_id, a.user_id, a.username, a.display_name, a.avatar_path, a.avatar_preset,
         a.local_date, a.photo_path, a.created_at, a.reto_id, a.kind, a.amount, a.unit,
         a.o_count, a.x_count, a.my_vote, a.approvals_needed, a.photo_counts
  from all_rows a
  where (p_before is null or a.created_at < p_before
         or (p_before_id is not null and a.created_at = p_before and a.checkin_id < p_before_id))
  order by a.created_at desc, a.checkin_id desc
  limit v_limit;
end;
$$;

revoke execute on function public.group_wall(uuid, timestamptz, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.group_wall(uuid, timestamptz, uuid, integer)
  to authenticated;

-- ================================================================== 6. my_groups counting
drop function if exists public.my_groups();
create function public.my_groups()
returns table (
  id uuid, name text, icon text, color text, role text, member_count integer,
  commitment_name text, commitment_icon text, target_per_week integer, requires_photo boolean,
  my_done integer, my_counts boolean, complied_count integer, counted_count integer, streak integer, archived boolean,
  my_habit_id uuid, my_habit_ids uuid[], retos jsonb, al_dia_count integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := public.groups_actor();
begin
  return query
  with mine as (
    select x.id, x.name, x.icon, x.color, x.archived_at, x.timezone,
           (coalesce(x.archived_at, pg_catalog.now()) at time zone x.timezone)::date as ldate
    from public.groups x
    where x.id in (select m.group_id from public.group_members m where m.user_id = v_uid and m.left_at is null)
  ),
  live as (
    select r.*, mine.ldate, mine.archived_at as g_archived, mine.timezone,
           public.groups_week_start(mine.ldate) as wk
    from public.group_retos r
    join mine on mine.id = r.group_id
    where public.groups_reto_live(r.archived_at)
       or (mine.archived_at is not null and (r.archived_at is null or r.archived_at > mine.archived_at))
  ),
  first_reto as (
    select distinct on (live.group_id) live.*
    from live
    order by live.group_id, case when live.kind = 'marca' then 0 else 1 end, live.sort_order, live.created_at, live.id
  ),
  links as (
    select m.group_id, m.user_id, m.role, m.habit_id as member_habit, m.counts_from, m.joined_on, m.left_at,
           r.id as reto_id, r.kind, r.wk, r.ldate, r.g_archived,
           l.habit_id,
           case when r.next_effective_from is not null and r.next_effective_from <= r.ldate
                then case when r.kind = 'marca' then r.next_target_per_week else r.next_quantity_target end
                else case when r.kind = 'marca' then r.target_per_week else r.quantity_target end
           end as target,
           case when r.kind <> 'marca' then false
                when r.next_effective_from is not null and r.next_effective_from <= r.ldate then coalesce(r.next_requires_photo, r.requires_photo)
                else r.requires_photo end as photo,
           case when r.next_effective_from is not null and r.next_effective_from <= r.ldate
                then coalesce(r.next_approvals_needed, r.approvals_needed)
                else r.approvals_needed end as approvals
    from public.group_members m
    join live r on r.group_id = m.group_id
    left join public.group_member_retos l on l.member_id = m.id and l.reto_id = r.id
    where m.left_at is null
  ),
  progress as (
    select links.group_id, links.user_id, links.role, links.member_habit, links.counts_from, links.reto_id, links.kind,
           links.target, links.wk,
           case
             when links.habit_id is null then 0
             when links.kind = 'marca' then (
               select pg_catalog.count(*)::numeric from public.checkins c
               join public.habits h on h.id = c.habit_id and h.visibility <> 'private'
               where c.habit_id = links.habit_id and c.local_date between links.wk and links.wk + 6
                 and c.local_date >= links.joined_on
                 and public.groups_marca_checkin_counts(c, links.photo, links.approvals)
                 and (links.g_archived is null or (c.created_at <= links.g_archived and c.local_date <= links.ldate))
             )
             else (
               select coalesce(pg_catalog.sum(e.amount), 0) from public.quantity_entries e
               join public.habits h on h.id = e.habit_id and h.visibility <> 'private'
               join public.profiles p on p.id = links.user_id
               where e.habit_id = links.habit_id
                 and e.local_date = (pg_catalog.now() at time zone p.timezone)::date
                 and e.local_date >= links.joined_on
                 and (links.g_archived is null or e.local_date <= links.ldate)
             )
           end as done
    from links
  ),
  member_al as (
    select progress.group_id, progress.user_id, progress.counts_from, progress.wk,
           coalesce(pg_catalog.bool_and(progress.done >= progress.target) filter (where progress.habit_ok), true) as al_dia
    from (
      select p.*, (l.habit_id is not null) as habit_ok
      from progress p
      join links l on l.group_id = p.group_id and l.user_id = p.user_id and l.reto_id = p.reto_id
    ) progress
    group by progress.group_id, progress.user_id, progress.counts_from, progress.wk
  ),
  agg as (
    select m.group_id,
           pg_catalog.count(*)::int as member_count,
           (pg_catalog.count(*) filter (where m.counts_from <= public.groups_week_start(mine.ldate)))::int as counted,
           (pg_catalog.count(*) filter (where m.counts_from <= public.groups_week_start(mine.ldate) and m.al_dia))::int as al_dia
    from member_al m
    join mine on mine.id = m.group_id
    group by m.group_id
  ),
  st as (
    select s.group_id, coalesce(pg_catalog.min(s.rn) filter (where not s.ok) - 1, pg_catalog.count(*))::int as streak
    from (
      select w.group_id, (w.members_complied * 2 >= w.members_counted) as ok,
             pg_catalog.row_number() over (partition by w.group_id order by w.week_start desc) as rn
      from public.group_weeks w
      where w.members_counted > 0 and w.group_id in (select mine.id from mine)
    ) s group by s.group_id
  )
  select mine.id, mine.name, mine.icon, mine.color, me.role, agg.member_count,
         case when fr.next_effective_from is not null and fr.next_effective_from <= mine.ldate then fr.next_name else fr.name end,
         case when fr.next_effective_from is not null and fr.next_effective_from <= mine.ldate then fr.next_icon else fr.icon end,
         coalesce(case when fr.next_effective_from is not null and fr.next_effective_from <= mine.ldate then fr.next_target_per_week else fr.target_per_week end, 7),
         case when fr.kind = 'marca' then
           case when fr.next_effective_from is not null and fr.next_effective_from <= mine.ldate then fr.next_requires_photo else fr.requires_photo end
         else false end,
         coalesce((select pg_catalog.trunc(p.done)::int from progress p
                   where p.group_id = mine.id and p.user_id = v_uid and p.reto_id = fr.id), 0),
         (me.counts_from <= public.groups_week_start(mine.ldate)),
         agg.al_dia, agg.counted, coalesce(st.streak, 0), (mine.archived_at is not null),
         (select l.habit_id from public.group_member_retos l
            join public.group_members mm on mm.id = l.member_id
            join public.group_retos rr on rr.id = l.reto_id
           where mm.group_id = mine.id and mm.user_id = v_uid and mm.left_at is null and l.habit_id is not null
             and (
               public.groups_reto_live(rr.archived_at)
               or (mine.archived_at is not null and (rr.archived_at is null or rr.archived_at > mine.archived_at))
             )
           order by rr.sort_order, rr.created_at, rr.id
           limit 1),
         coalesce((
           select pg_catalog.array_agg(l.habit_id order by rr.sort_order, rr.created_at, rr.id)
           from public.group_member_retos l
           join public.group_members mm on mm.id = l.member_id
           join public.group_retos rr on rr.id = l.reto_id
           where mm.group_id = mine.id and mm.user_id = v_uid and mm.left_at is null and l.habit_id is not null
             and (
               public.groups_reto_live(rr.archived_at)
               or (mine.archived_at is not null and (rr.archived_at is null or rr.archived_at > mine.archived_at))
             )
         ), '{}'::uuid[]),
         coalesce((
           select pg_catalog.jsonb_agg(public.groups_reto_json(rr, mine.ldate) order by rr.sort_order, rr.created_at, rr.id)
           from public.group_retos rr
           where rr.group_id = mine.id and (
             public.groups_reto_live(rr.archived_at)
             or (mine.archived_at is not null and (rr.archived_at is null or rr.archived_at > mine.archived_at))
           )
         ), '[]'::jsonb),
         agg.al_dia
  from mine
  join agg on agg.group_id = mine.id
  join public.group_members me on me.group_id = mine.id and me.user_id = v_uid and me.left_at is null
  left join first_reto fr on fr.group_id = mine.id
  left join st on st.group_id = mine.id
  order by (mine.archived_at is not null), mine.name, mine.id;
end;
$$;

revoke execute on function public.my_groups() from public, anon, authenticated;
grant execute on function public.my_groups() to authenticated;

-- ================================================================== 7. week close counting
create or replace function public.groups_close_week(p_group_id uuid, p_week date, p_now timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.groups;
  v_from timestamptz;
  v_to timestamptz;
  v_counted int;
  v_complied int;
  v_rows int;
  v_fine uuid;
  v_fine_amount int;
  v_name text;
  v_target int;
  v_photo boolean;
  v_had_week_reto boolean;
begin
  select x.* into g from public.groups x where x.id = p_group_id;
  perform public.groups_ensure_retos(g.id);
  v_from := p_week::timestamp at time zone g.timezone;
  v_to := (p_week + 7)::timestamp at time zone g.timezone;
  v_fine := public.groups_fine_for_week(g.id, p_week);

  select exists (
    select 1 from public.group_retos r
    where r.group_id = g.id and r.created_at < v_to
      and (r.archived_at is null or r.archived_at >= v_to)
  ) into v_had_week_reto;

  insert into public.group_week_retos (
    group_id, week_start, reto_id, kind, name, icon, target_per_week, requires_photo,
    quantity_unit, quantity_target, sort_order
  )
  select g.id, p_week, r.id, r.kind, r.name, r.icon, r.target_per_week,
         public.groups_reto_photo_needed(r, p_week),
         r.quantity_unit, r.quantity_target, r.sort_order
  from public.group_retos r
  where r.group_id = g.id
    and (r.archived_at is null or r.archived_at >= v_to)
    and (r.created_at < v_to or not v_had_week_reto)
  on conflict do nothing;

  with mm as (
    select m.id as member_id, m.user_id, m.habit_id, m.joined_on, m.joined_at, m.left_at, m.left_reason, m.counts_from,
           case when m.left_at is not null and m.left_at < v_to then (m.left_at at time zone g.timezone)::date end as left_on
    from public.group_members m
    where m.group_id = g.id and m.joined_at < v_to and (m.left_at is null or m.left_at > v_from)
  ),
  cand as (
    select distinct on (mm.user_id) mm.user_id,
           (mm.left_at is null or mm.left_at >= v_to)
             and not exists (select 1 from mm x where x.user_id = mm.user_id and x.left_reason in ('removed', 'account_deleted')) as counted
    from mm
    where mm.counts_from <= p_week
    order by mm.user_id, mm.joined_at desc
  ),
  retos as (
    select w.* from public.group_week_retos w
    where w.group_id = g.id and w.week_start = p_week
  ),
  linked as (
    select cand.user_id, retos.reto_id, retos.kind, retos.target_per_week, retos.requires_photo, retos.quantity_target,
           exists (
             select 1 from mm
             join public.group_member_retos l on l.member_id = mm.member_id and l.reto_id = retos.reto_id
             where mm.user_id = cand.user_id and l.habit_id is not null
           ) as linked
    from cand
    cross join retos
  ),
  marca_done as (
    select linked.user_id, linked.reto_id, pg_catalog.count(distinct c.local_date)::int as done
    from linked
    join mm on mm.user_id = linked.user_id
    join public.group_member_retos l on l.member_id = mm.member_id and l.reto_id = linked.reto_id and l.habit_id is not null
    left join public.checkins c
      on c.habit_id = l.habit_id and c.local_date between p_week and p_week + 6 and c.local_date >= mm.joined_on
     and (mm.left_on is null or c.local_date <= mm.left_on)
     and public.groups_marca_checkin_counts(
           c,
           linked.requires_photo,
           coalesce((select public.groups_reto_approvals(rr, p_week) from public.group_retos rr where rr.id = linked.reto_id), 1))
    where linked.kind = 'marca' and linked.linked
    group by linked.user_id, linked.reto_id
  ),
  cantidad_days as (
    select linked.user_id, linked.reto_id, d.day,
           coalesce((
             select pg_catalog.sum(e.amount)
             from mm
             join public.group_member_retos l on l.member_id = mm.member_id and l.reto_id = linked.reto_id and l.habit_id is not null
             join public.quantity_entries e on e.habit_id = l.habit_id and e.local_date = d.day
             where mm.user_id = linked.user_id and d.day >= mm.joined_on
               and (mm.left_on is null or d.day <= mm.left_on)
           ), 0) as amount,
           public.groups_cantidad_target_on(r, d.day) as day_target
    from linked
    join public.group_retos r on r.id = linked.reto_id
    join mm on mm.user_id = linked.user_id
    join lateral (
      select gs::date as day
      from pg_catalog.generate_series(
        greatest(p_week, mm.joined_on),
        least(p_week + 6, coalesce(mm.left_on, p_week + 6)),
        interval '1 day'
      ) gs
    ) d on true
    where linked.kind = 'cantidad' and linked.linked
  ),
  cantidad_done as (
    select user_id, reto_id,
           pg_catalog.count(distinct day) filter (where amount >= day_target)::int as done,
           pg_catalog.count(distinct day)::int as target
    from cantidad_days
    group by user_id, reto_id
  ),
  reto_res as (
    select linked.user_id, linked.reto_id, linked.linked, linked.kind,
           case
             when not linked.linked then 0
             when linked.kind = 'marca' then coalesce(marca_done.done, 0)
             else coalesce(cantidad_done.done, 0)
           end as done,
           case
             when not linked.linked then 0
             when linked.kind = 'marca' then linked.target_per_week
             else coalesce(cantidad_done.target, 0)
           end as target,
           case
             when not linked.linked then false
             when linked.kind = 'marca' then coalesce(marca_done.done, 0) >= linked.target_per_week
             else coalesce(cantidad_done.done, 0) >= coalesce(cantidad_done.target, 0)
                  and coalesce(cantidad_done.target, 0) > 0
           end as complied
    from linked
    left join marca_done on marca_done.user_id = linked.user_id and marca_done.reto_id = linked.reto_id
    left join cantidad_done on cantidad_done.user_id = linked.user_id and cantidad_done.reto_id = linked.reto_id
  ),
  ins_reto as (
    insert into public.group_week_reto_results (group_id, week_start, user_id, reto_id, linked, done, target, complied)
    select g.id, p_week, reto_res.user_id, reto_res.reto_id, reto_res.linked, reto_res.done, reto_res.target, reto_res.complied
    from reto_res
    on conflict do nothing
    returning user_id
  ),
  member_res as (
    select cand.user_id, cand.counted,
           case
             when (select pg_catalog.count(*) from retos) = 1 and (select kind from retos limit 1) = 'marca' then
               coalesce((select rr.done from reto_res rr where rr.user_id = cand.user_id limit 1), 0)
             when (select pg_catalog.count(*) from retos) = 1 then
               coalesce((select rr.done from reto_res rr where rr.user_id = cand.user_id limit 1), 0)
             else coalesce((select pg_catalog.count(*)::int from reto_res rr where rr.user_id = cand.user_id and rr.linked and rr.complied), 0)
           end as done,
           case
             when (select pg_catalog.count(*) from retos) = 1 and (select kind from retos limit 1) = 'marca' then
               coalesce((select rr.target from reto_res rr where rr.user_id = cand.user_id limit 1), g.target_per_week)
             when (select pg_catalog.count(*) from retos) = 1 then
               coalesce((select rr.target from reto_res rr where rr.user_id = cand.user_id limit 1), 7)
             else coalesce((select pg_catalog.count(*)::int from reto_res rr where rr.user_id = cand.user_id and rr.linked), 0)
           end as target,
           not exists (
             select 1 from reto_res rr
             where rr.user_id = cand.user_id and rr.linked and not rr.complied
           ) as complied
    from cand
  ),
  ins as (
    insert into public.group_week_results (group_id, week_start, user_id, done, target, complied, counted, bound)
    select g.id, p_week, member_res.user_id, member_res.done, member_res.target, member_res.complied, member_res.counted,
           v_fine is not null and exists (select 1 from public.group_fine_members b
                                          where b.fine_id = v_fine and b.user_id = member_res.user_id and b.bound_from <= p_week
                                            and (b.bound_until is null or b.bound_until > p_week))
    from member_res
    on conflict do nothing
    returning counted, complied
  )
  select (pg_catalog.count(*) filter (where ins.counted))::int,
         (pg_catalog.count(*) filter (where ins.counted and ins.complied))::int
    into v_counted, v_complied from ins;

  select coalesce(w.name, g.commitment_name),
         coalesce(w.target_per_week, case when w.kind = 'cantidad' then 7 else g.target_per_week end),
         coalesce(w.requires_photo, g.requires_photo)
    into v_name, v_target, v_photo
  from public.group_week_retos w
  where w.group_id = g.id and w.week_start = p_week
  order by w.sort_order, w.reto_id
  limit 1;
  if v_name is null then
    v_name := g.commitment_name;
    v_target := g.target_per_week;
    v_photo := g.requires_photo;
  end if;

  v_fine_amount := (select f.amount from public.group_fines f where f.id = v_fine);
  insert into public.group_weeks (group_id, week_start, closed_at, commitment_name, target_per_week, requires_photo,
                                  members_counted, members_complied, fine_id, fine_amount)
  values (g.id, p_week, p_now, v_name, v_target, v_photo, v_counted, v_complied, v_fine, v_fine_amount)
  on conflict do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 1 then
    insert into public.notifications (user_id, type, payload)
    select r.user_id, 'group_week_closed',
           pg_catalog.jsonb_build_object('group_id', g.id, 'group_name', g.name, 'week_start', p_week,
                                         'complied', r.complied, 'members_complied', v_complied, 'members_counted', v_counted)
    from public.group_week_results r
    join public.group_members m on m.group_id = r.group_id and m.user_id = r.user_id and m.left_at is null
    join public.profiles p on p.id = r.user_id and p.deleted_at is null
    where r.group_id = g.id and r.week_start = p_week and r.counted;
  end if;

  select w.fine_id, w.fine_amount into v_fine, v_fine_amount
  from public.group_weeks w where w.group_id = g.id and w.week_start = p_week;
  if v_fine is not null then
    with d as (
      insert into public.group_fund_debts (group_id, fine_id, week_start, debtor_id, amount)
      select g.id, v_fine, p_week, r.user_id, v_fine_amount
      from public.group_week_results r
      join public.profiles p on p.id = r.user_id and p.deleted_at is null
      where r.group_id = g.id and r.week_start = p_week and r.bound
        and (
          not r.complied
          or exists (
            select 1 from public.group_week_reto_results x
            where x.group_id = r.group_id and x.week_start = r.week_start and x.user_id = r.user_id and not x.linked
          )
        )
      on conflict (group_id, week_start, debtor_id) do nothing
      returning debtor_id, amount
    )
    insert into public.notifications (user_id, type, payload)
    select d.debtor_id, 'group_fund_debt',
           pg_catalog.jsonb_build_object('group_id', g.id, 'group_name', g.name, 'week_start', p_week, 'amount', d.amount)
    from d;
  end if;
end;
$$;

revoke execute on function public.groups_close_week(uuid, date, timestamptz) from public, anon, authenticated;

create or replace function public.groups_close_group(p_group_id uuid, p_now timestamptz)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.groups;
  v_wk date;
  v_today date;
  v_n int := 0;
  v_from timestamptz;
  v_to timestamptz;
begin
  if exists (select 1 from public.group_fines f where f.group_id = p_group_id and f.status = 'proposed' and f.expires_at <= p_now) then
    begin
      perform 1 from public.groups x where x.id = p_group_id for update;
      perform public.groups_expire_fines(p_group_id, p_now);
    exception when others then
      raise warning 'groups_close_group % expiry: %', p_group_id, sqlerrm;
      return -1;
    end;
  end if;
  loop
    perform public.groups_apply_pending(p_group_id, p_now);
    select x.* into g from public.groups x where x.id = p_group_id;
    exit when g.archived_at is not null;
    select coalesce(pg_catalog.max(w.week_start) + 7,
                    public.groups_week_start((g.created_at at time zone g.timezone)::date))
      into v_wk from public.group_weeks w where w.group_id = g.id;
    v_today := (p_now at time zone g.timezone)::date;
    exit when v_wk + 7 > v_today;
    v_from := v_wk::timestamp at time zone g.timezone;
    v_to := (v_wk + 7)::timestamp at time zone g.timezone;
    -- members can still vote O/X for 24 hours: wait until the last photos of the week are older than that
    if exists (
      select 1
      from public.group_retos r
      join public.group_member_retos l on l.reto_id = r.id and l.habit_id is not null
      join public.group_members m on m.id = l.member_id
      join public.checkins c on c.habit_id = l.habit_id
      where r.group_id = g.id and r.kind = 'marca' and public.groups_reto_photo_needed(r, v_wk)
        and (r.archived_at is null or r.archived_at >= v_to)
        and c.local_date between v_wk and v_wk + 6 and c.photo_path is not null
        and c.created_at > p_now - interval '24 hours'
    ) or (
      g.requires_photo and exists (
        select 1 from public.group_members m
        join public.checkins c on c.habit_id = m.habit_id
        where m.group_id = g.id and c.local_date between v_wk and v_wk + 6 and c.photo_path is not null
          and c.created_at > p_now - interval '24 hours'
      )
    ) then
      exit;
    end if;
    begin
      perform public.groups_close_week(g.id, v_wk, p_now);
      v_n := v_n + 1;
    exception when others then
      raise warning 'groups_close_group % week %: %', g.id, v_wk, sqlerrm;
      return -(v_n + 1);
    end;
  end loop;
  return v_n;
end;
$$;

revoke execute on function public.groups_close_group(uuid, timestamptz) from public, anon, authenticated;

-- Photo O/X replaces admin reject as the way a group photo stops counting.
-- Fellow members must still read a live photo-reto photo after reject so they can vote.
create or replace function public.group_proof_readable(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null or p_name is null
     or p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$' then
    return false;
  end if;
  v_id := ((pg_catalog.regexp_match(p_name, '^[^/]+/([^/]+)\.jpg$'))[1])::uuid;
  return exists (
    select 1
    from public.checkins c
    join public.group_member_retos ol on ol.habit_id = c.habit_id and ol.is_live
    join public.group_retos r on r.id = ol.reto_id and r.kind = 'marca'
    join public.group_members om on om.id = ol.member_id and om.user_id = c.user_id and om.is_live
    join public.groups g on g.id = om.group_id and g.archived_at is null
    join public.habits hb on hb.id = c.habit_id and hb.visibility <> 'private'
    join public.group_members me on me.group_id = om.group_id and me.user_id = v_uid and me.is_live
    where c.id = v_id and c.photo_path = p_name and c.local_date >= om.joined_on
      and (c.rejected_at is null or public.groups_reto_photo_needed(r, c.local_date))
  ) or exists (
    select 1
    from public.group_checkin_rejections rj
    join public.checkins c on c.id = rj.checkin_id
    join public.groups g on g.id = rj.group_id and g.archived_at is null
    join public.habits hb on hb.id = c.habit_id and hb.visibility <> 'private'
    join public.group_members me on me.group_id = rj.group_id and me.user_id = v_uid and me.role = 'admin' and me.left_at is null and me.is_live
    join public.group_members om on om.group_id = rj.group_id and om.user_id = c.user_id and om.left_at is null
    join public.group_member_retos ol on ol.member_id = om.id and ol.habit_id = c.habit_id
    join public.group_retos r on r.id = ol.reto_id and r.kind = 'marca'
    where rj.checkin_id = v_id and c.photo_path = p_name and c.rejected_at is not null and c.local_date >= om.joined_on
      and not exists (select 1 from public.group_weeks w
                      where w.group_id = rj.group_id and w.week_start = public.groups_week_start(c.local_date))
  );
end;
$$;

revoke execute on function public.group_proof_readable(text) from public, anon, authenticated;
grant execute on function public.group_proof_readable(text) to authenticated;

-- Fresh apply writes marca photo/approvals history on insert and on apply.
create or replace function public.groups_insert_reto(p_group_id uuid, p_reto jsonb, p_sort int)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_kind text := p_reto ->> 'kind';
begin
  perform public.groups_validate_reto(p_reto);
  if v_kind = 'marca' then
    insert into public.group_retos (
      group_id, kind, name, icon, target_per_week, requires_photo, approvals_needed, sort_order
    ) values (
      p_group_id, 'marca', pg_catalog.btrim(p_reto ->> 'name'), p_reto ->> 'icon',
      (p_reto ->> 'targetPerWeek')::int, (p_reto ->> 'requiresPhoto')::boolean,
      coalesce((p_reto ->> 'approvalsNeeded')::int, 1), p_sort
    ) returning id into v_id;
  else
    insert into public.group_retos (
      group_id, kind, name, icon, requires_photo, quantity_unit, quantity_label, quantity_target,
      quantity_step, quantity_display, glass_ml, sort_order
    ) values (
      p_group_id, 'cantidad', pg_catalog.btrim(p_reto ->> 'name'), p_reto ->> 'icon', false,
      p_reto -> 'quantity' ->> 'unit',
      case when p_reto -> 'quantity' ->> 'unit' = 'custom' then pg_catalog.btrim(p_reto -> 'quantity' ->> 'label') end,
      (p_reto -> 'quantity' ->> 'target')::numeric,
      (p_reto -> 'quantity' ->> 'step')::numeric,
      p_reto -> 'quantity' ->> 'display',
      coalesce((p_reto -> 'quantity' ->> 'glassMl')::int, 250),
      p_sort
    ) returning id into v_id;
    insert into public.group_reto_quantity_targets (reto_id, effective_from, quantity_target)
    values (v_id, date '1970-01-01', (p_reto -> 'quantity' ->> 'target')::numeric);
  end if;
  return v_id;
end;
$$;

revoke execute on function public.groups_insert_reto(uuid, jsonb, integer) from public, anon, authenticated;

create or replace function public.groups_apply_pending(p_group_id uuid, p_now timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.groups g
  set commitment_name = g.next_commitment_name, commitment_icon = g.next_commitment_icon,
      target_per_week = g.next_target_per_week, requires_photo = g.next_requires_photo,
      next_commitment_name = null, next_commitment_icon = null, next_target_per_week = null,
      next_requires_photo = null, next_effective_from = null
  where g.id = p_group_id and g.next_effective_from is not null
    and g.next_effective_from <= (p_now at time zone g.timezone)::date
    and exists (select 1 from public.group_weeks w where w.group_id = g.id and w.week_start = g.next_effective_from - 7);

  insert into public.group_reto_quantity_targets (reto_id, effective_from, quantity_target)
  select r.id, r.next_effective_from, r.next_quantity_target
  from public.group_retos r
  where r.group_id = p_group_id and r.kind = 'cantidad' and r.next_effective_from is not null
    and r.next_quantity_target is not null
    and r.next_effective_from <= (p_now at time zone (select g.timezone from public.groups g where g.id = p_group_id))::date
    and exists (select 1 from public.group_weeks w where w.group_id = p_group_id and w.week_start = r.next_effective_from - 7)
  on conflict (reto_id, effective_from) do update set quantity_target = excluded.quantity_target;

  insert into public.group_reto_photo_rules (reto_id, effective_from, requires_photo, approvals_needed)
  select r.id, r.next_effective_from,
         coalesce(r.next_requires_photo, r.requires_photo),
         greatest(1, least(10, coalesce(r.next_approvals_needed, r.approvals_needed, 1)))
  from public.group_retos r
  where r.group_id = p_group_id and r.kind = 'marca' and r.next_effective_from is not null
    and r.next_effective_from <= (p_now at time zone (select g.timezone from public.groups g where g.id = p_group_id))::date
    and exists (select 1 from public.group_weeks w where w.group_id = p_group_id and w.week_start = r.next_effective_from - 7)
  on conflict (reto_id, effective_from) do update
    set requires_photo = excluded.requires_photo,
        approvals_needed = excluded.approvals_needed;

  update public.habits h
     set quantity_target = r.next_quantity_target
    from public.group_member_retos l
    join public.group_retos r on r.id = l.reto_id
   where r.group_id = p_group_id and r.kind = 'cantidad' and r.next_effective_from is not null
     and r.next_quantity_target is not null
     and r.next_effective_from <= (p_now at time zone (select g.timezone from public.groups g where g.id = p_group_id))::date
     and exists (select 1 from public.group_weeks w where w.group_id = p_group_id and w.week_start = r.next_effective_from - 7)
     and l.habit_id = h.id and l.is_live
     and h.quantity_target < r.next_quantity_target;

  update public.habits h
     set requires_photo = true
    from public.group_member_retos l
    join public.group_retos r on r.id = l.reto_id
   where r.group_id = p_group_id and r.kind = 'marca' and r.next_effective_from is not null
     and r.next_requires_photo
     and r.next_effective_from <= (p_now at time zone (select g.timezone from public.groups g where g.id = p_group_id))::date
     and exists (select 1 from public.group_weeks w where w.group_id = p_group_id and w.week_start = r.next_effective_from - 7)
     and l.habit_id = h.id and l.is_live
     and not h.requires_photo;

  update public.group_retos r
  set name = r.next_name,
      icon = r.next_icon,
      target_per_week = case when r.kind = 'marca' then r.next_target_per_week else r.target_per_week end,
      requires_photo = case when r.kind = 'marca' then r.next_requires_photo else false end,
      approvals_needed = case when r.kind = 'marca' then coalesce(r.next_approvals_needed, r.approvals_needed) else r.approvals_needed end,
      quantity_unit = case when r.kind = 'cantidad' then r.next_quantity_unit else r.quantity_unit end,
      quantity_label = case when r.kind = 'cantidad' then r.next_quantity_label else r.quantity_label end,
      quantity_target = case when r.kind = 'cantidad' then r.next_quantity_target else r.quantity_target end,
      quantity_step = case when r.kind = 'cantidad' then r.next_quantity_step else r.quantity_step end,
      quantity_display = case when r.kind = 'cantidad' then r.next_quantity_display else r.quantity_display end,
      glass_ml = case when r.kind = 'cantidad' then r.next_glass_ml else r.glass_ml end,
      next_name = null, next_icon = null, next_target_per_week = null, next_requires_photo = null,
      next_approvals_needed = null, next_quantity_unit = null, next_quantity_label = null,
      next_quantity_target = null, next_quantity_step = null, next_quantity_display = null,
      next_glass_ml = null, next_effective_from = null
  where r.group_id = p_group_id and r.next_effective_from is not null
    and r.next_effective_from <= (p_now at time zone (select g.timezone from public.groups g where g.id = p_group_id))::date
    and exists (select 1 from public.group_weeks w where w.group_id = p_group_id and w.week_start = r.next_effective_from - 7);
end;
$$;

revoke execute on function public.groups_apply_pending(uuid, timestamptz) from public, anon, authenticated;
