-- A gym workout can be at home or at a saved gym. "Gym" counts only when the
-- phone, at save time, is within 200 m of that place. Google location history
-- is not available to the app, so a later edit of an already verified day
-- does not ask for a new point.

create function public.distance_meters(
  p_lat1 double precision,
  p_lng1 double precision,
  p_lat2 double precision,
  p_lng2 double precision
)
returns double precision
language sql
immutable
parallel safe
as $$
  select 6371000 * 2 * asin(least(1::double precision, sqrt(
    power(sin(radians(p_lat2 - p_lat1) / 2), 2)
    + cos(radians(p_lat1)) * cos(radians(p_lat2)) * power(sin(radians(p_lng2 - p_lng1) / 2), 2)
  )));
$$;

revoke all on function public.distance_meters(double precision, double precision, double precision, double precision)
  from public, anon, authenticated;

create table public.gym_places (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  name text not null,
  lat double precision not null,
  lng double precision not null,
  updated_at timestamptz not null default now(),
  constraint gym_places_name_len check (char_length(btrim(name)) between 1 and 120),
  constraint gym_places_lat check (lat between -90 and 90),
  constraint gym_places_lng check (lng between -180 and 180)
);

alter table public.gym_places enable row level security;
revoke all on public.gym_places from public, anon, authenticated;
grant select, insert, update, delete on public.gym_places to authenticated;

create policy gym_places_owner on public.gym_places
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create trigger gym_places_forbid_deleted_actor
  before insert or update or delete on public.gym_places
  for each statement execute function public.forbid_deleted_actor();

alter table public.workout_sessions
  add column venue text,
  add column at_gym boolean not null default false,
  add constraint workout_sessions_venue check (venue is null or venue in ('home', 'gym')),
  add constraint workout_sessions_at_gym check (at_gym = false or venue = 'gym');

drop function public.save_workout(uuid, text[], jsonb);

create function public.save_workout(
  p_checkin_id uuid,
  p_day_types text[],
  p_sets jsonb,
  p_venue text default null,
  p_lat double precision default null,
  p_lng double precision default null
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

  insert into public.workout_sessions as s (user_id, habit_id, checkin_id, local_date, day_types, venue, at_gym)
  values (v_uid, v_habit, p_checkin_id, v_date, p_day_types, p_venue, v_at_gym)
  on conflict (checkin_id) do update
    set day_types = excluded.day_types,
        updated_at = pg_catalog.now(),
        venue = case when p_venue is null then s.venue else excluded.venue end,
        at_gym = case when p_venue is null then s.at_gym else excluded.at_gym end
  returning s.id into v_id;

  delete from public.workout_sets w where w.session_id = v_id;
  insert into public.workout_sets (session_id, user_id, local_date, exercise_id, position, reps, weight_kg)
  select v_id, v_uid, v_date, (e.value ->> 'exercise_id')::uuid, (e.ordinality - 1)::smallint,
         (e.value ->> 'reps')::int, (e.value ->> 'kg')::numeric
  from jsonb_array_elements(p_sets) with ordinality e;

  return v_id;
end;
$$;

revoke all on function public.save_workout(uuid, text[], jsonb, text, double precision, double precision)
  from public, anon;
grant execute on function public.save_workout(uuid, text[], jsonb, text, double precision, double precision)
  to authenticated;
