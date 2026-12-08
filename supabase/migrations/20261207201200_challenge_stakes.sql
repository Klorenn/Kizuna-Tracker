-- A challenge stake is money, nothing, or a written consequence.
-- Money stays a fine above 0 with no note, and a miss still creates a debt.
-- Zero with a null note is "sin multa". Zero with a note is the consequence.
-- Debts keep amount > 0: the closer skips the insert when the fine is 0.

do $$
declare
  r record;
begin
  for r in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'challenges'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%fine_amount > 0%'
  loop
    execute format('alter table public.challenges drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.challenges
  drop constraint if exists challenges_fine_amount_check;

alter table public.challenges
  add constraint challenges_fine_amount_check check (fine_amount >= 0);

alter table public.challenges
  add column if not exists stake_note text;

alter table public.challenges
  drop constraint if exists challenges_stake_note_len;

alter table public.challenges
  add constraint challenges_stake_note_len
  check (stake_note is null or char_length(stake_note) between 1 and 80);

alter table public.challenges
  drop constraint if exists challenges_stake_exclusive;

alter table public.challenges
  add constraint challenges_stake_exclusive
  check (fine_amount = 0 or stake_note is null);
