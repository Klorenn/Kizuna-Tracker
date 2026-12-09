-- Gym routines: a named, ordered list of exercises a user can start a workout from.
-- Tables are written only through save_routine / delete_routine. save_workout learns
-- to remember which routine a session came from.

begin;

create table public.workout_routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_routines_name_len check (char_length(btrim(name)) between 1 and 40)
);
create unique index workout_routines_user_name on public.workout_routines (user_id, lower(name));

create table public.workout_routine_exercises (
  routine_id uuid not null references public.workout_routines (id) on delete cascade,
  user_id uuid not null,
  exercise_id uuid not null references public.exercises (id),
  position smallint not null,
  primary key (routine_id, position),
  constraint workout_routine_exercises_position check (position between 0 and 19),
  constraint workout_routine_exercises_unique unique (routine_id, exercise_id)
);
create index workout_routine_exercises_exercise on public.workout_routine_exercises (exercise_id);

alter table public.workout_sessions
  add column routine_id uuid references public.workout_routines (id) on delete set null;
create index workout_sessions_routine on public.workout_sessions (routine_id);

alter table public.workout_routines enable row level security;
alter table public.workout_routine_exercises enable row level security;
revoke all on public.workout_routines, public.workout_routine_exercises from public, anon, authenticated;
grant select on public.workout_routines, public.workout_routine_exercises to authenticated;
grant all on public.workout_routines, public.workout_routine_exercises to service_role;

create policy workout_routines_read_own on public.workout_routines
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy workout_routine_exercises_read_own on public.workout_routine_exercises
  for select to authenticated
  using (user_id = (select auth.uid()));

create function public.save_routine(p_id uuid, p_name text, p_exercise_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid := p_id;
begin
  if v_uid is null
     or not exists (select 1 from public.profiles p where p.id = v_uid and p.deleted_at is null) then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform pg_advisory_xact_lock(hashtext(v_uid::text));

  if p_id is not null and not exists (
    select 1 from public.workout_routines r where r.id = p_id and r.user_id = v_uid
  ) then
    raise exception 'routine_not_found';
  end if;
  if coalesce(cardinality(p_exercise_ids), 0) = 0 then
    raise exception 'routine_empty';
  end if;
  if cardinality(p_exercise_ids) > 20 then
    raise exception 'too_many_exercises';
  end if;
  if (select count(distinct i) from unnest(p_exercise_ids) i) < cardinality(p_exercise_ids) then
    raise exception 'routine_duplicate_exercise';
  end if;
  if exists (
    select 1 from unnest(p_exercise_ids) i
    where not exists (
      select 1 from public.exercises x
      where x.id = i and (x.user_id is null or (x.user_id = v_uid and x.archived_at is null))
    )
  ) then
    raise exception 'exercise_not_found';
  end if;
  if exists (
    select 1 from public.workout_routines r
    where r.user_id = v_uid and lower(r.name) = lower(btrim(p_name)) and r.id is distinct from p_id
  ) then
    raise exception 'routine_name_taken';
  end if;
  if p_id is null and (select count(*) from public.workout_routines r where r.user_id = v_uid) >= 10 then
    raise exception 'routine_limit';
  end if;

  if p_id is null then
    insert into public.workout_routines (user_id, name)
    values (v_uid, btrim(p_name))
    returning id into v_id;
  else
    update public.workout_routines r
    set name = btrim(p_name), updated_at = pg_catalog.now()
    where r.id = p_id;
  end if;

  delete from public.workout_routine_exercises e where e.routine_id = v_id;
  insert into public.workout_routine_exercises (routine_id, user_id, exercise_id, position)
  select v_id, v_uid, e.exercise_id, (e.ord - 1)::smallint
  from unnest(p_exercise_ids) with ordinality e (exercise_id, ord);

  return v_id;
end;
$$;

create function public.delete_routine(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null
     or not exists (select 1 from public.profiles p where p.id = v_uid and p.deleted_at is null) then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  delete from public.workout_routines r where r.id = p_id and r.user_id = v_uid;
  if not found then
    raise exception 'routine_not_found';
  end if;
end;
$$;

drop function public.save_workout(uuid, text[], jsonb, text, double precision, double precision);

create function public.save_workout(
  p_checkin_id uuid,
  p_day_types text[],
  p_sets jsonb,
  p_venue text default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_routine_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_date date;
  v_habit uuid;
  v_log_type text;
  v_id uuid;
  v_el jsonb;
  v_reps numeric;
  v_kg numeric;
  v_ids uuid[] := '{}';
  v_glat double precision;
  v_glng double precision;
  v_at_gym boolean := false;
begin
  if v_uid is null
     or not exists (select 1 from public.profiles p where p.id = v_uid and p.deleted_at is null) then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if p_routine_id is not null and not exists (
    select 1 from public.workout_routines r where r.id = p_routine_id and r.user_id = v_uid
  ) then
    raise exception 'routine_not_found';
  end if;

  select c.local_date, c.habit_id, h.log_type into v_date, v_habit, v_log_type
  from public.checkins c
  join public.habits h on h.id = c.habit_id
  where c.id = p_checkin_id and c.user_id = v_uid;
  if not found then
    raise exception 'checkin_not_found';
  end if;
  if v_log_type <> 'workout' then
    raise exception 'log_type_mismatch';
  end if;

  if not public.workout_day_types_valid(p_day_types) then
    raise exception 'invalid_day_types';
  end if;

  if p_venue is not null and p_venue not in ('home', 'gym') then
    raise exception 'invalid_venue';
  end if;

  if p_venue = 'gym' then
    select g.lat, g.lng into v_glat, v_glng
    from public.gym_places g
    where g.user_id = v_uid;
    if not found then
      raise exception 'gym_missing';
    end if;
    if p_lat is null or p_lng is null then
      if exists (
        select 1 from public.workout_sessions s
        where s.checkin_id = p_checkin_id and s.user_id = v_uid and s.at_gym
      ) then
        v_at_gym := true;
      else
        raise exception 'location_required';
      end if;
    elsif p_lat < -90 or p_lat > 90 or p_lng < -180 or p_lng > 180
       or public.distance_meters(p_lat, p_lng, v_glat, v_glng) > 200 then
      raise exception 'not_at_gym';
    else
      v_at_gym := true;
    end if;
  end if;

  if jsonb_typeof(p_sets) is distinct from 'array' then
    raise exception 'invalid_set';
  end if;
  if jsonb_array_length(p_sets) > 200 then
    raise exception 'too_many_sets';
  end if;

  for v_el in select e.value from jsonb_array_elements(p_sets) e loop
    if jsonb_typeof(v_el) is distinct from 'object'
       or jsonb_typeof(v_el -> 'exercise_id') is distinct from 'string'
       or (v_el ->> 'exercise_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or jsonb_typeof(v_el -> 'reps') is distinct from 'number'
       or jsonb_typeof(v_el -> 'kg') is distinct from 'number' then
      raise exception 'invalid_set';
    end if;
    v_reps := (v_el ->> 'reps')::numeric;
    v_kg := (v_el ->> 'kg')::numeric;
    if v_reps <> trunc(v_reps) or v_reps < 1 or v_reps > 1000
       or v_kg < 0 or v_kg > 999.99 or round(v_kg, 2) <> v_kg then
      raise exception 'invalid_set';
    end if;
    v_ids := v_ids || (v_el ->> 'exercise_id')::uuid;
  end loop;

  if exists (
    select 1 from unnest(v_ids) i
    where not exists (
      select 1 from public.exercises x
      where x.id = i and (x.user_id is null or x.user_id = v_uid)
    )
  ) then
    raise exception 'exercise_not_found';
  end if;
  if (select count(distinct i) from unnest(v_ids) i) > 20 then
    raise exception 'too_many_exercises';
  end if;
  if exists (select 1 from unnest(v_ids) i group by i having count(*) > 10) then
    raise exception 'too_many_sets';
  end if;

  insert into public.workout_sessions as s (user_id, habit_id, checkin_id, local_date, day_types, venue, at_gym, routine_id)
  values (v_uid, v_habit, p_checkin_id, v_date, p_day_types, p_venue, v_at_gym, p_routine_id)
  on conflict (checkin_id) do update
    set day_types = excluded.day_types,
        updated_at = pg_catalog.now(),
        venue = case when p_venue is null then s.venue else excluded.venue end,
        at_gym = case when p_venue is null then s.at_gym else excluded.at_gym end,
        routine_id = case when p_routine_id is null and jsonb_array_length(p_sets) > 0
                          then s.routine_id else excluded.routine_id end
  returning s.id into v_id;

  delete from public.workout_sets w where w.session_id = v_id;
  insert into public.workout_sets (session_id, user_id, local_date, exercise_id, position, reps, weight_kg)
  select v_id, v_uid, v_date, (e.value ->> 'exercise_id')::uuid, (e.ordinality - 1)::smallint,
         (e.value ->> 'reps')::int, (e.value ->> 'kg')::numeric
  from jsonb_array_elements(p_sets) with ordinality e;

  return v_id;
end;
$$;

revoke all on function public.save_routine(uuid, text, uuid[]) from public, anon;
grant execute on function public.save_routine(uuid, text, uuid[]) to authenticated;
revoke all on function public.delete_routine(uuid) from public, anon;
grant execute on function public.delete_routine(uuid) to authenticated;
revoke all on function public.save_workout(uuid, text[], jsonb, text, double precision, double precision, uuid)
  from public, anon;
grant execute on function public.save_workout(uuid, text[], jsonb, text, double precision, double precision, uuid)
  to authenticated;

notify pgrst, 'reload schema';

commit;
