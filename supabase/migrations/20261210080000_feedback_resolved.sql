-- Reports can be marked as solved (archived out of the inbox) and reopened. Independent of
-- feedback.status. Written only by the admin panel through the service role.
begin;

alter table public.feedback
  add column if not exists resolved_at timestamptz,
  add column if not exists resolved_by uuid references auth.users(id) on delete set null;

create index if not exists feedback_pending_created_idx
  on public.feedback (created_at desc) where resolved_at is null;
create index if not exists feedback_resolved_at_idx
  on public.feedback (resolved_at desc) where resolved_at is not null;

-- No client write grants: authenticated keeps select only (table-level, from the feedback migration).

commit;
