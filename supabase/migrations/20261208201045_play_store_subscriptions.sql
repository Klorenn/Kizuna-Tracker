-- Play purchases are verified server-side. Authenticated clients may only read
-- their own entitlement; purchase-token hashes and source-of-truth status stay
-- server-only so client requests cannot grant or transfer Plus access.
create table public.subscription_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null check (plan in ('monthly', 'annual')),
  status text not null check (status in ('active', 'canceling', 'grace_period', 'on_hold', 'paused', 'expired', 'revoked')),
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table public.subscription_entitlements enable row level security;
revoke all on public.subscription_entitlements from anon, authenticated;
grant select on public.subscription_entitlements to authenticated;
grant all on public.subscription_entitlements to service_role;
create policy subscription_entitlements_read_own on public.subscription_entitlements
  for select to authenticated using (user_id = (select auth.uid()));

create table public.google_play_subscription_tokens (
  token_hash text primary key check (length(token_hash) = 64),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id text not null check (product_id = 'kizuna_plus'),
  plan text not null check (plan in ('monthly', 'annual')),
  state text not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table public.google_play_subscription_tokens enable row level security;
revoke all on public.google_play_subscription_tokens from anon, authenticated;
grant all on public.google_play_subscription_tokens to service_role;
