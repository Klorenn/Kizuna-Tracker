-- A practice stake matches a challenge stake: money, nothing, or a written consequence.
-- Money stays a fine above 0 with no note. Zero with a null note is "sin multa".
-- Zero with a note is the consequence. Practice never writes the debts table.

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
      and t.relname = 'personal_challenges'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%fine_amount%'
      and pg_get_constraintdef(c.oid) not ilike '%stake_note%'
  loop
    execute format('alter table public.personal_challenges drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.personal_challenges
  drop constraint if exists personal_challenges_fine_amount_check;

alter table public.personal_challenges
  add constraint personal_challenges_fine_amount_check
  check (fine_amount >= 0 and fine_amount <= 10000000);

alter table public.personal_challenges
  add column if not exists stake_note text;

alter table public.personal_challenges
  drop constraint if exists personal_challenges_stake_note_len;

alter table public.personal_challenges
  add constraint personal_challenges_stake_note_len
  check (stake_note is null or char_length(stake_note) between 1 and 80);

alter table public.personal_challenges
  drop constraint if exists personal_challenges_stake_exclusive;

alter table public.personal_challenges
  add constraint personal_challenges_stake_exclusive
  check (fine_amount = 0 or stake_note is null);
