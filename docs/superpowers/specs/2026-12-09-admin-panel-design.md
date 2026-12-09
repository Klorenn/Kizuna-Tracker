# Admin panel expansion — design

## Intent
The owner runs Kizuna from /admin instead of the Supabase SQL editor: see how the app is doing at a glance, find any user, gift or revoke Plus, suspend abusive accounts, and see who has a subscription. Every write the panel makes is logged.

## Current state
- `/admin` is an index with two link cards (Reportes with the "nuevos" count, Errores).
- `/admin/reportes` (feedback inbox, `setFeedbackStatus`) and `/admin/errores` (client_errors, last 7 days).
- Each page and the one action repeat the gate inline: `isAdminUser(user.id, process.env.ADMIN_USER_IDS)` from `src/lib/client-errors/admin.ts`, else `notFound()`. Data goes through `createAdminClient()` (service role).
- Plus gifts already exist as service-role-only RPCs `grant_plus(p_username, p_months, p_reason)` and `revoke_plus_grant(p_id)` (migration `20261209120000_plus_grants.sql`), run by hand from the SQL editor.

## Goals
1. **Resumen** (`/admin`): users total, new in the last 7 and 30 days, active users (at least one non-rejected check-in in the last 7 days), check-ins per day for the last 14 days (a plain bar list), Play subscribers by plan and status, users with an active Plus gift, deleted accounts, feedback "nuevo", client errors in the last 24 h, and the last 50 admin actions. All counts come from one RPC, `admin_stats()`, in one round trip.
2. **Usuarios** (`/admin/usuarios`): search by username, name or email (at least 2 characters, at most 50 results), through the RPC `admin_search_users(p_query)`, which reads `auth.users` for the email.
3. **Ficha de usuario** (`/admin/usuarios/[id]`): email, created, last sign-in, account state (activa | suspendida | eliminada), habits count, check-ins count and last check-in date, Play entitlement (plan, status, expiry), Plus gifts (active and history), their feedback, and the admin actions on them.
4. **Acciones** on the ficha, each a native `<form action>` server action:
   - **Regalar Plus**: months 1–36, reason 1–120 chars → `grant_plus(username, months, reason)`. Not for deleted accounts.
   - **Revocar regalo**: `revoke_plus_grant(id)`, only for a grant of that user.
   - **Suspender**: reason 1–200 chars → GoTrue `auth.admin.updateUserById(id, { ban_duration: '876000h' })`, then every session of the user is revoked (`admin_revoke_sessions`). Not yourself, not any `ADMIN_USER_IDS` user, not a deleted account.
   - **Reactivar**: `ban_duration: 'none'`. Never for a deleted account: account deletion bans with the same mechanism, so lifting the ban would resurrect it.
5. **Suscripciones** (`/admin/suscripciones`): Play entitlements with username, plan, status and expiry, filtered by status chips; and the active Plus gifts with username, expiry and reason.
6. **Registro de acciones**: table `admin_actions`, written by the server action after the operation succeeds.
7. **One gate and a shared nav**: `requireAdmin()` is called by every admin page and every admin action. `AdminNav` (Resumen, Usuarios, Suscripciones, Reportes, Errores) is rendered by each page.

## Non-goals
Broadcast push notifications. Content moderation (check-ins, photos, groups). Editing user data (names, email, habits). Hard deletes. Roles other than the `ADMIN_USER_IDS` allowlist.

## Constraints
- UI copy is Latin American Spanish with tú. Timestamps render as `toISOString().replace("T"," ").slice(0,16) + " UTC"`; day buckets are UTC.
- Styling follows the existing admin pages: `<main className="mx-auto w-full max-w-3xl px-5 py-8">`, `<h1 className="text-title text-ink">`, cards `rounded-xl border border-line p-3`, chips `rounded-full border px-3 py-1` (active `border-ink font-semibold`), filters in URL search params. Pages are `force-dynamic` with `robots: { index: false, follow: false }`.
- **Gate in every page and every action**, never only a layout: in the App Router a page renders concurrently with its layout, and a server action is a public POST endpoint.
- Actions validate every input (UUIDs, integers, lengths) before any call. Failures and successes come back as `?ok=<code>` / `?error=<code>` on the ficha URL (a redirect), mapped to Spanish copy; no client component is needed.
- Strict TDD. Pure logic lives in `src/lib/admin/*` with unit tests; the RPCs are covered by pgTAP.

## Data
Migration `20261209220000_admin_panel.sql`, in one transaction:
- `public.admin_actions(id uuid pk default gen_random_uuid(), admin_id uuid not null references auth.users(id) on delete cascade, target_user_id uuid not null references auth.users(id) on delete cascade, action text not null check (action in ('grant_plus','revoke_plus','suspend','unsuspend')), detail text check (detail is null or char_length(detail) <= 200), created_at timestamptz not null default now())`, indexed on `(target_user_id, created_at desc)` and `(created_at desc)`. RLS on with no policies; all revoked from `anon, authenticated`; `service_role` only.
- `checkins_local_date_idx on public.checkins (local_date)`, so the 7-day and 14-day aggregates do not scan every check-in.
- `admin_stats() returns jsonb`, `admin_search_users(p_query text) returns table(...)` and `admin_revoke_sessions(p_user uuid) returns void` (deletes the user's rows in `auth.sessions`; refresh tokens cascade). All three are `security definer set search_path = ''`, executable only by `service_role`.

**Audit ordering.** The operation runs first, then the log insert. If the insert fails, the operation stands (a ban or a gift is not rolled back) and the ficha shows "La acción se hizo, pero no se pudo registrar." There is no cross-system transaction: GoTrue is a separate service.

**Account deletion keeps `admin_actions`** (like `plus_grants` and `subscription_entitlements`): it is the owner's operational audit, not user content, and the soft delete never fires the FK cascade. The `purgeSocial` doc comment in `src/lib/delete-account-deps.ts` says so.

**Suspension takes effect** at once for new sign-ins and token refreshes (the ban) and for anything that calls `getUser()` (the sessions are gone). An access token already issued stays valid for local JWT checks (`getClaims` in the middleware, the mobile bearer check) until it expires (at most the JWT lifetime, 1 h by default). That window is accepted.

## Approaches
- **A. Service-role RPCs for the aggregate and auth reads, PostgREST for the rest (chosen).** One round trip for Resumen; email search needs `auth.users`, which PostgREST does not expose.
- B. Many PostgREST count queries from the page. Rejected: about 12 round trips per load, and no email search.
- C. `auth.admin.listUsers` paging for search. Rejected: no server-side filter, so it pages every user.

## Left to the builder
Exact markup of each section, and whether lists use `<details>`. The ficha shows the action forms only when they can apply (for example no Suspender on an admin), but the action re-checks every rule.
