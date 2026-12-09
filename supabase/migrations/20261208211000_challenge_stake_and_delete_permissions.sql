-- Challenges now accept stake_note and fine_amount = 0. The original INSERT grant
-- is column-scoped, so a new column is not writable until explicitly granted.
grant insert (stake_note) on public.challenges to authenticated;

-- Reassert the current delete contract so this rollout repairs an environment
-- that has the initial delete RPC but not its balanced-active extension.
create or replace function public.delete_challenge(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  c public.challenges%rowtype;
  v_net bigint;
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

  select coalesce(sum(
    case when d.debtor_id = c.creator_id then d.amount else -d.amount end
  ), 0)
  into v_net
  from public.debts d
  where d.challenge_id = p_id and d.paid_at is null;

  if v_net <> 0 then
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
