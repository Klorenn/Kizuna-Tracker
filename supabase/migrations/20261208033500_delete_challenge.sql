-- Delete a challenge that is no longer open, and a proposal the creator never got accepted.
-- An active challenge stays: the two players still cancel it together (request_cancel).
-- Unpaid debts block the delete. Paid debts, periods, items and results go with the row.
-- One transaction: a raise rolls every delete back.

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

  if c.status = 'active' then
    raise exception 'challenge_active';
  end if;

  if c.status = 'proposed' and v_uid <> c.creator_id then
    raise exception 'challenge_not_deletable';
  end if;

  if c.status not in ('proposed', 'finished', 'cancelled', 'declined') then
    raise exception 'challenge_not_deletable';
  end if;

  -- any unpaid debt aborts before a child row is removed
  if exists (
    select 1 from public.debts d
    where d.challenge_id = p_id and d.paid_at is null
  ) then
    raise exception 'unpaid_debts';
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
