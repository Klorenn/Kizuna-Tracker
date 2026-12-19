-- A participant can delete a challenge even when the other person is in it and debts are unpaid.
-- The row, its sub-retos, periods and debts go together. A proposal still belongs only to its creator.
-- The creator can also change the terms of a proposed or active challenge (frequency, weeks, stake).
-- Closed debts keep the amount they were written with. The new fine applies the next time a period closes.
-- Live sub-retos take the new weekly target, because scoring reads the item, not only the challenge row.

begin;

create or replace function public.delete_challenge(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  c public.challenges%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into c from public.challenges where id = p_id for update;
  if not found or v_uid not in (c.creator_id, c.rival_id) then
    raise exception 'challenge_not_found';
  end if;

  if c.status = 'proposed' and v_uid <> c.creator_id then
    raise exception 'challenge_not_deletable';
  end if;

  if c.status not in ('proposed', 'active', 'finished', 'cancelled', 'declined') then
    raise exception 'challenge_not_deletable';
  end if;

  delete from public.challenge_item_results where challenge_id = p_id;
  delete from public.challenge_items where challenge_id = p_id;
  delete from public.challenge_periods where challenge_id = p_id;
  delete from public.debts where challenge_id = p_id;
  delete from public.challenges where id = p_id;
end;
$$;

revoke all on function public.delete_challenge(uuid) from public, anon;
grant execute on function public.delete_challenge(uuid) to authenticated;

create or replace function public.update_challenge(
  p_id uuid,
  p_frequency text,
  p_weeks integer,
  p_fine integer,
  p_stake_note text,
  p_target integer default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  c public.challenges%rowtype;
  v_note text;
  v_target integer;
  v_today date;
  v_elapsed integer;
  v_closed integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into c from public.challenges where id = p_id for update;
  if not found then
    raise exception 'challenge_not_found';
  end if;
  if v_uid <> c.creator_id or c.status not in ('proposed', 'active') then
    raise exception 'challenge_not_editable';
  end if;

  if p_frequency is null or p_frequency not in ('daily', 'weekly') then
    raise exception 'invalid_frequency';
  end if;
  if p_weeks is null or p_weeks < 1 or p_weeks > 52 then
    raise exception 'invalid_weeks';
  end if;
  if p_fine is null or p_fine < 0 or p_fine > 10000000 then
    raise exception 'invalid_fine';
  end if;

  v_note := nullif(btrim(coalesce(p_stake_note, '')), '');
  if v_note is not null and char_length(v_note) > 80 then
    raise exception 'stake_note_long';
  end if;
  if p_fine > 0 and v_note is not null then
    raise exception 'stake_exclusive';
  end if;

  if p_frequency = 'weekly' then
    if p_target is null or p_target < 1 or p_target > 7 then
      raise exception 'invalid_target';
    end if;
    v_target := p_target;
  else
    v_target := null;
  end if;

  if c.starts_on is not null then
    v_today := (pg_catalog.now() at time zone c.timezone)::date;
    v_elapsed := greatest(1, ((v_today - c.starts_on) / 7) + 1);
    if p_weeks < v_elapsed then
      raise exception 'weeks_too_short';
    end if;
    if p_frequency is distinct from c.frequency_type then
      select count(*) into v_closed from public.challenge_periods where challenge_id = p_id;
      if v_closed > 0 then
        raise exception 'frequency_locked';
      end if;
    end if;
  end if;

  update public.challenges
  set frequency_type = p_frequency,
      target_per_week = v_target,
      weeks = p_weeks,
      fine_amount = p_fine,
      stake_note = v_note
  where id = p_id;

  -- challenges_sync_items copies the target onto the first live sub-reto only.
  update public.challenge_items
  set target_per_week = v_target
  where challenge_id = p_id
    and status in ('proposed', 'active');
end;
$$;

revoke all on function public.update_challenge(uuid, text, integer, integer, text, integer) from public, anon;
grant execute on function public.update_challenge(uuid, text, integer, integer, text, integer) to authenticated;

commit;
