# Admin Panel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner sees app health on /admin, finds any user, gifts or revokes Plus, suspends or reactivates accounts, and lists subscriptions, with every write logged in `admin_actions`.

**Architecture:** One migration adds `admin_actions`, a `checkins(local_date)` index and three service-role-only RPCs: `admin_stats()` (all Resumen numbers as one jsonb), `admin_search_users(p_query)` (joins `auth.users` for email) and `admin_revoke_sessions(p_user)`. Every admin page and action calls `requireAdmin()` (`src/lib/admin/require-admin.ts`). Pure parsing, guards, copy and formatting live in `src/lib/admin/*`. User actions are native `<form action>` server actions in `src/app/(app)/admin/usuarios/actions.ts` that end in a redirect carrying `?ok=` or `?error=`.

**Tech Stack:** Next.js 15 App Router, Supabase (Postgres, RLS, pgTAP, GoTrue admin API via `@supabase/auth-js` 2.119), Vitest (node env, `renderToStaticMarkup` for markup checks).

**Spec:** `docs/superpowers/specs/2026-12-09-admin-panel-design.md`

## Global Constraints
- Branch `feat/admin-panel` (from `main`). Do not push until Task 7.
- UI copy is Latin American Spanish with tú, never voseo. Timestamps: `formatUtc` (Task 2) = `toISOString().replace("T"," ").slice(0,16) + " UTC"`, `"—"` for null.
- Admin styling: `<main className="mx-auto w-full max-w-3xl px-5 py-8">`, `<h1 className="text-title text-ink">`, cards `rounded-xl border border-line p-3`, chips `rounded-full border px-3 py-1` (active `border-ink font-semibold`). Pages: `export const dynamic = "force-dynamic"` and `robots: { index: false, follow: false }`.
- **Every admin page and every admin server action calls `requireAdmin()` first.** No layout-only gating.
- Limits: search query trimmed 2–100 chars, max 50 results; Plus months integer 1–36; Plus reason trimmed 1–120; suspend reason trimmed 1–200; `admin_actions.detail` ≤ 200; recent actions list 50.
- Ban values: suspend `ban_duration: '876000h'`, reactivate `ban_duration: 'none'`.
- Audit order: operation first, then `admin_actions` insert. A failed insert redirects with `?error=audit_failed`; the operation is not undone.
- Account deletion keeps `admin_actions` (no change to `DELETE_ORDER`).
- pgTAP: run only `supabase/tests/admin_panel.test.sql`, plus `plus_grants.test.sql` and `feedback.test.sql` as regression checks (other files have pre-existing unrelated failures). Never run `next build`. Never commit `.cursor/`, `.playwright-mcp/`, `.pnpm-store/` or `loot-ceremony/`. Conventional commits, no AI attribution.

## Review Focus
1. A non-admin (or signed-out) POST to any of the four user actions writes nothing: no RPC, no GoTrue call, no audit row. Pinned in Task 5 (one test per action with a non-admin `getUser`).
2. Suspending yourself or another `ADMIN_USER_IDS` user is refused even when the form is forged (the button is hidden, the action still checks). Pinned in Task 5 (`canSuspend` unit tests and an action test with `targetId = ADMIN`).
3. Reactivating a soft-deleted account (`profiles.deleted_at` set) is refused, so the deletion ban is never lifted. Pinned in Task 5 (`updateUserById` not called).
4. `admin_stats`, `admin_search_users` and `admin_revoke_sessions` are not executable by `anon` or `authenticated`, so emails and counts never leak through PostgREST. Pinned in Task 1 (`has_function_privilege` checks and a `throws_ok` as `authenticated`).
5. A search with `%`, `_` or a 1-char query does not dump the user table. Pinned in Task 1 (wildcards matched literally, 1 char returns 0 rows) and Task 4 (`normalizeSearchQuery`).

---

### Task 1: Database: `admin_actions`, stats, search, session revocation

**Files:**
- Create: `supabase/migrations/20261209220000_admin_panel.sql`
- Test: `supabase/tests/admin_panel.test.sql` (fixtures like `supabase/tests/plus_grants.test.sql`; insert `auth.users (id, email, created_at)` and matching `profiles`)
- Modify (generated): `src/lib/supabase/database.types.ts`

**Interfaces:**
- Produces:
  - `public.admin_actions` exactly as in the spec's Data section, with indexes `admin_actions_target_idx (target_user_id, created_at desc)` and `admin_actions_created_idx (created_at desc)`.
  - `checkins_local_date_idx on public.checkins (local_date)`.
  - `public.admin_stats() returns jsonb` with keys: `users_total` (profiles with `deleted_at is null`), `users_new_7d`, `users_new_30d` (same filter, `created_at >= now() - interval 'N days'`), `users_deleted`, `active_7d` (distinct `checkins.user_id` with `rejected_at is null and local_date >= current_date - 6`), `checkins_daily` (array of `{"date":"YYYY-MM-DD","count":n}` for `current_date - 13 .. current_date`, oldest first, zero-filled via `generate_series`, non-rejected only), `subscriptions` (array of `{"plan","status","count"}` from `subscription_entitlements`, ordered by plan, status), `plus_gifted` (distinct users with a grant `revoked_at is null and expires_at > now()`), `feedback_new` (status `'nuevo'`), `errors_24h` (`coalesce(sum(count),0)` of `client_errors` with `last_seen_at >= now() - interval '24 hours'`).
  - `public.admin_search_users(p_query text) returns table(id uuid, username text, display_name text, email text, created_at timestamptz, last_sign_in_at timestamptz, banned_until timestamptz, deleted_at timestamptz)`. `display_name` = `coalesce(nullif(btrim(p.display_name), ''), p.first_name || ' ' || p.last_name)`. Empty result when `char_length(btrim(coalesce(p_query,''))) < 2`. Pattern is `'%' || <btrim(p_query) with \ % _ escaped> || '%'`, matched with `ilike` against `username::text`, `first_name || ' ' || last_name`, `display_name` and `u.email`. Order: exact case-insensitive username match first, then `p.created_at desc`. `limit 50`.
  - `public.admin_revoke_sessions(p_user uuid) returns void`: `delete from auth.sessions where user_id = p_user`.
  - All three: `language plpgsql|sql security definer set search_path = ''`, `revoke execute ... from public, anon, authenticated`, `grant execute ... to service_role`.

- [ ] **Step 1: Write the failing pgTAP test.** It asserts:
  - `admin_actions` has RLS on; `authenticated` and `anon` have no SELECT, INSERT, UPDATE or DELETE on it; an insert with `action = 'delete'` throws `23514`; a 201-char `detail` throws `23514`.
  - For each of `admin_stats()`, `admin_search_users(text)`, `admin_revoke_sessions(uuid)`: not executable by `anon` nor `authenticated`, executable by `service_role`. Under `set local role authenticated` with a user's jwt claims, `select public.admin_stats()` throws `42501`.
  - Fixtures: users A (`created_at now() - 40 days`), B (`now() - 3 days`), C deleted (`deleted_at` set); A has check-ins on `current_date` and `current_date - 2`, plus one rejected on `current_date - 1`; B one entitlement `('monthly','active')`; A one active grant and one revoked grant; one `feedback` row `'nuevo'`; one `client_errors` row `count = 4` seen now and one seen 2 days ago.
  - `admin_stats()`: compare each key against counts computed in the test **as deltas from a baseline** taken before the fixtures (the local DB may hold seed rows), or wrap the test so only fixture rows exist. Concretely assert: `users_new_7d` grew by 1, `users_deleted` by 1, `active_7d` by 1, `jsonb_array_length(checkins_daily) = 14`, its last element's `date = current_date::text` and its count grew by 1 for today and **not** for `current_date - 1` (rejected), `plus_gifted` grew by 1, `errors_24h` grew by 4.
  - `admin_search_users('a')` returns 0 rows; `admin_search_users('  ')` returns 0.
  - Search by an email fragment (`'admintest-a@'`) returns A only, with `email = 'admintest-a@example.com'`.
  - Search by username fragment and by `'First Last'` both find A; A's exact username sorts first when B's username contains it (`'adm_a'` vs `'adm_a2'`).
  - `admin_search_users('%%')` and `('__')` return 0 rows (no username or email contains those literally).
  - With 55 fixture users sharing the prefix `bulk_`, `admin_search_users('bulk_')` returns 50.
  - The deleted user C is found and has `deleted_at` not null.
  - `admin_revoke_sessions(A)`: after inserting two `auth.sessions (id, user_id)` rows for A and one for B, A has 0 sessions and B still has 1.
- [ ] **Step 2: Run** `supabase test db supabase/tests/admin_panel.test.sql` (local stack running). Expected: FAIL, `admin_actions` does not exist.
- [ ] **Step 3: Write the migration** as specified under Interfaces, wrapped in `begin; … commit;`. Grant `all on public.admin_actions to service_role`. If the session-deletion test fails with `permission denied for table sessions`, stop and report to the user (fallback: drop `admin_revoke_sessions` and rely on the ban plus JWT expiry; the spec's 1 h window then also covers `getUser()` callers).
- [ ] **Step 4: Run** `supabase migration up`, then `supabase test db supabase/tests/admin_panel.test.sql`. Expected: PASS. Then `supabase test db supabase/tests/plus_grants.test.sql` and `supabase test db supabase/tests/feedback.test.sql`: no new failures vs `main`.
- [ ] **Step 5: Regenerate types** with `supabase gen types typescript --local > src/lib/supabase/database.types.ts`. The diff adds only `admin_actions` and the three functions.
- [ ] **Step 6: Commit** `feat(admin): add admin actions table and admin rpcs`.

### Task 2: `requireAdmin`, `AdminNav`, `formatUtc`, refactor existing admin pages

**Files:**
- Create: `src/lib/admin/require-admin.ts`, `src/lib/admin/format.ts`, `src/components/admin/AdminNav.tsx`
- Modify: `src/app/(app)/admin/page.tsx`, `src/app/(app)/admin/reportes/page.tsx`, `src/app/(app)/admin/reportes/actions.ts`, `src/app/(app)/admin/errores/page.tsx`
- Test: `tests/unit/admin-require.test.ts`, `tests/unit/admin-nav.test.ts`, `tests/unit/admin-format.test.ts`; `tests/unit/admin-feedback-action.test.ts` must stay green unchanged.

**Interfaces:**
- Consumes: `isAdminUser` from `@/lib/client-errors/admin`, `createServerClient`.
- Produces:
  - `requireAdmin(): Promise<{ userId: string }>` — `import "server-only"`; `getUser()`, then `notFound()` unless `isAdminUser(id, process.env.ADMIN_USER_IDS)`.
  - `formatUtc(iso: string | null | undefined): string`
  - `type AdminSection = 'resumen' | 'usuarios' | 'suscripciones' | 'reportes' | 'errores'`; `ADMIN_NAV: readonly { section: AdminSection; href: string; label: string }[]` = Resumen `/admin`, Usuarios `/admin/usuarios`, Suscripciones `/admin/suscripciones`, Reportes `/admin/reportes`, Errores `/admin/errores`.
  - `AdminNav({ current }: { current: AdminSection })` — a `<nav aria-label="Admin">` of chips; the current one has `aria-current="page"` and `border-ink font-semibold`.

- [ ] **Step 1: Write the failing tests.**
  - `requireAdmin` (mocks as in `admin-feedback-action.test.ts`, plus `vi.mock('server-only', () => ({}))`): admin → resolves `{ userId: ADMIN }`; other user → rejects `NEXT_NOT_FOUND`; `user: null` → rejects; `ADMIN_USER_IDS` unset → rejects.
  - `formatUtc('2026-12-09T14:05:33.000Z')` → `'2026-12-09 14:05 UTC'`; `formatUtc(null)` → `'—'`.
  - `renderToStaticMarkup(AdminNav({ current: 'usuarios' }))` contains the five hrefs in order, exactly one `aria-current="page"`, and it is on the `/admin/usuarios` link.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/admin-require.test.ts tests/unit/admin-nav.test.ts tests/unit/admin-format.test.ts`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement**, then replace the inline gate in `admin/page.tsx`, `reportes/page.tsx`, `reportes/actions.ts` and `errores/page.tsx` with `await requireAdmin()`, render `<AdminNav current=… />` above each `<h1>`, and use `formatUtc` where those pages format timestamps.
- [ ] **Step 4: Run** `pnpm vitest run tests/unit/admin-require.test.ts tests/unit/admin-nav.test.ts tests/unit/admin-format.test.ts tests/unit/admin-feedback-action.test.ts tests/unit/client-errors-admin.test.ts` and `pnpm tsc --noEmit -p .`. Expected: PASS.
- [ ] **Step 5: Commit** `refactor(admin): share the admin gate and nav`.

### Task 3: Resumen

**Files:**
- Create: `src/lib/admin/stats.ts`
- Modify: `src/app/(app)/admin/page.tsx`
- Test: `tests/unit/admin-stats.test.ts`

**Interfaces:**
- Consumes: `requireAdmin`, `AdminNav`, `formatUtc` (Task 2); `admin_stats` RPC and `admin_actions` (Task 1).
- Produces:
  - `type AdminStats = { usersTotal: number; usersNew7d: number; usersNew30d: number; usersDeleted: number; active7d: number; checkinsDaily: { date: string; count: number }[]; subscriptions: { plan: string; status: string; count: number }[]; plusGifted: number; feedbackNew: number; errors24h: number }`
  - `toAdminStats(raw: unknown): AdminStats` — maps the snake_case keys; any missing or non-numeric number becomes `0`, a non-array list becomes `[]`.
  - `barPercent(count: number, max: number): number` — `0` when `max <= 0`, else `Math.round(count / max * 100)`.
  - `ACTION_LABEL: Record<'grant_plus'|'revoke_plus'|'suspend'|'unsuspend', string>` = `'Regaló Plus'`, `'Revocó un regalo'`, `'Suspendió'`, `'Reactivó'`.

- [ ] **Step 1: Write the failing tests.** `toAdminStats({users_total: 5, checkins_daily: [{date:'2026-12-09', count: 3}], subscriptions: [{plan:'monthly', status:'active', count:2}]})` equals the full object with those values and every other number `0`; `toAdminStats(null)` is all zeros and empty arrays; `toAdminStats({users_total: '7'})` gives `usersTotal: 0`. `barPercent(3, 12)` → `25`; `barPercent(0, 0)` → `0`. `ACTION_LABEL.suspend` → `'Suspendió'`.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/admin-stats.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, then rebuild `admin/page.tsx` (title "Resumen"): `requireAdmin()`, then in parallel `rpc('admin_stats')` and `from('admin_actions').select('id,admin_id,target_user_id,action,detail,created_at').order('created_at',{ascending:false}).limit(50)` plus a `profiles` read (`id, username`, `.in('id', …)`) for the target usernames. Sections: a grid of number cards (Usuarios, Nuevos 7 días, Nuevos 30 días, Activos 7 días, Plus regalado, Cuentas eliminadas, Reportes nuevos → link `/admin/reportes?status=nuevo`, Errores 24 h → link `/admin/errores`); "Check-ins por día" as 14 rows (`date`, a `div` with `style={{ width: \`${barPercent}%\` }}`, count); "Suscripciones Play" as `plan · status: count` rows ("Sin suscripciones." when empty); "Acciones recientes" with `formatUtc`, `ACTION_LABEL`, a link to `/admin/usuarios/<target>` labeled `@username`, and `detail`. If the RPC errors, show "No se pudieron leer las métricas." and still render the rest.
- [ ] **Step 4: Run** `pnpm vitest run tests/unit/admin-stats.test.ts` and `pnpm tsc --noEmit -p .`. Expected: PASS. Manual on `pnpm dev` as an admin: `/admin` renders numbers; as a non-admin it 404s.
- [ ] **Step 5: Commit** `feat(admin): add the summary dashboard`.

### Task 4: Usuarios: search and ficha (read-only)

**Files:**
- Create: `src/lib/admin/users.ts`, `src/app/(app)/admin/usuarios/page.tsx`, `src/app/(app)/admin/usuarios/[id]/page.tsx`
- Test: `tests/unit/admin-users.test.ts`

**Interfaces:**
- Consumes: Task 2 helpers; `admin_search_users` (Task 1); `plusAccess` from `@/lib/subscription-access`.
- Produces (in `src/lib/admin/users.ts`, pure):
  - `UUID_RE` (same regex as `reportes/actions.ts`) and `isUuid(v: unknown): v is string`.
  - `normalizeSearchQuery(v: unknown): string | null` — first value if array, trimmed; `null` unless length 2–100.
  - `type AccountState = 'activa' | 'suspendida' | 'eliminada'`; `accountState(u: { bannedUntil: string | null; deletedAt: string | null }, now = Date.now()): AccountState` — `eliminada` if `deletedAt`, else `suspendida` if `bannedUntil` parses to a time `> now`, else `activa`.
  - `ACCOUNT_STATE_LABEL: Record<AccountState, string>` = `'Activa'`, `'Suspendida'`, `'Eliminada'`.

- [ ] **Step 1: Write the failing tests.** `isUuid('33333333-3333-4333-8333-333333333333')` true, `isUuid('1 or 1=1')` false, `isUuid(null)` false. `normalizeSearchQuery('  ana ')` → `'ana'`; `'a'` → `null`; `['pau', 'x']` → `'pau'`; 101 chars → `null`; `undefined` → `null`. `accountState({bannedUntil: null, deletedAt: '2026-12-01T00:00:00Z'})` → `'eliminada'` (even with a future ban); future `bannedUntil` → `'suspendida'`; past `bannedUntil` → `'activa'`.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/admin-users.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **`/admin/usuarios`**: `requireAdmin()`; a GET `<form>` with `name="q"` (`minLength={2}`, `maxLength={100}`, placeholder "Usuario, nombre o email"); when `normalizeSearchQuery(sp.q)` is null show "Escribe al menos 2 caracteres."; else `rpc('admin_search_users', { p_query })` and list cards linking to `/admin/usuarios/<id>`: `@username`, display name, email, `Alta formatUtc(created_at)`, `Último acceso formatUtc(last_sign_in_at)`, state label. Empty → "Sin resultados.". 50 results → note "Mostrando los primeros 50.".
  - **`/admin/usuarios/[id]`**: `requireAdmin()`; `notFound()` unless `isUuid(id)`. In parallel: `auth.admin.getUserById(id)` (email, `created_at`, `last_sign_in_at`, `banned_until`), `profiles` (`username, first_name, last_name, deleted_at`), habits count (`select('id',{count:'exact',head:true}).eq('user_id',id)`), check-ins count (same, `rejected_at is null`), last check-in (`select('local_date').eq('user_id',id).is('rejected_at',null).order('local_date',{ascending:false}).limit(1)`), `subscription_entitlements` (maybe single), `plus_grants` (all, `created_at desc`), `feedback` (`kind,body,status,created_at`, latest 20), `admin_actions` (`target_user_id = id`, latest 50). `notFound()` if both the auth user and the profile are missing. Sections: Cuenta, Actividad, Suscripción (Play + `plusAccess` → "Plus hasta …"), Regalos (active vs revocados/vencidos), Reportes, Historial de acciones. Leave a placeholder region for Task 5's forms.
- [ ] **Step 4: Run** `pnpm vitest run tests/unit/admin-users.test.ts` and `pnpm tsc --noEmit -p .`. Expected: PASS. Manual: search by an email fragment finds the user; a garbage id 404s.
- [ ] **Step 5: Commit** `feat(admin): add user search and user detail`.

### Task 5: User actions with audit log

**Files:**
- Create: `src/lib/admin/actions.ts` (pure parsing, guards, copy), `src/app/(app)/admin/usuarios/actions.ts` (`'use server'`)
- Modify: `src/app/(app)/admin/usuarios/[id]/page.tsx` (forms and flash message), `src/lib/delete-account-deps.ts` (`purgeSocial` doc comment only)
- Test: `tests/unit/admin-actions-pure.test.ts`, `tests/unit/admin-user-actions.test.ts` (mocks modeled on `admin-feedback-action.test.ts`: `createServerClient` → `getUser`; `createAdminClient` → `{ rpc, from, auth: { admin: { updateUserById, getUserById } } }`; `next/navigation` → `notFound` and `redirect` both throw, `redirect` throws `Error('NEXT_REDIRECT:' + url)`)

**Interfaces:**
- Consumes: `requireAdmin`, `isUuid`, `accountState` (Tasks 2, 4); RPCs `grant_plus`, `revoke_plus_grant`, `admin_revoke_sessions`; table `admin_actions`.
- Produces:
  - In `src/lib/admin/actions.ts`:
    - `type AdminCode = 'granted' | 'revoked' | 'suspended' | 'unsuspended' | 'invalid' | 'self' | 'target_admin' | 'deleted' | 'not_found' | 'failed' | 'audit_failed'`
    - `ADMIN_MESSAGES: Record<AdminCode, string>` = granted `'Plus regalado.'`, revoked `'Regalo revocado.'`, suspended `'Cuenta suspendida.'`, unsuspended `'Cuenta reactivada.'`, invalid `'Revisa los datos del formulario.'`, self `'No puedes suspender tu propia cuenta.'`, target_admin `'No puedes suspender a otro admin.'`, deleted `'Esa cuenta está eliminada.'`, not_found `'No encontramos ese usuario o regalo.'`, failed `'No se pudo completar la acción. Inténtalo de nuevo.'`, audit_failed `'La acción se hizo, pero no se pudo registrar.'`
    - `adminMessage(v: unknown): string | null` — copy for a known code, else `null`.
    - `parseGrant(fd: FormData): { ok: true; userId: string; months: number; reason: string } | { ok: false }` — fields `userId`, `months` (`/^\d+$/`, 1–36), `reason` (trimmed 1–120).
    - `parseSuspend(fd: FormData): { ok: true; userId: string; reason: string } | { ok: false }` — reason trimmed 1–200.
    - `canSuspend(actorId: string, targetId: string, allowlist: string | undefined): 'self' | 'target_admin' | null`
  - In `src/app/(app)/admin/usuarios/actions.ts`, all `(fd: FormData) => Promise<never>` that redirect to `/admin/usuarios/<userId>?ok=<code>` or `?error=<code>` (to `/admin/usuarios?error=invalid` when the user id itself is invalid) and `revalidatePath('/admin')` on success:
    - `grantPlus` — profile `deleted_at` set → `deleted`; no profile → `not_found`; `rpc('grant_plus', { p_username, p_months, p_reason })`; audit `{ action: 'grant_plus', detail: \`${months} meses: ${reason}\` }`.
    - `revokePlusGrant` — fields `userId`, `grantId` (both UUID); the grant must exist with `user_id = userId` and `revoked_at is null`, else `not_found`; `rpc('revoke_plus_grant', { p_id })`; audit `{ action: 'revoke_plus', detail: grantId }`.
    - `suspendUser` — `canSuspend` first; deleted → `deleted`; `updateUserById(userId, { ban_duration: '876000h' })`; then `rpc('admin_revoke_sessions', { p_user })` (an error there → `failed`, after the audit insert, since the ban already stands); audit `{ action: 'suspend', detail: reason }`.
    - `unsuspendUser` — deleted → `deleted` and **no** GoTrue call; `updateUserById(userId, { ban_duration: 'none' })`; audit `{ action: 'unsuspend', detail: null }`.
    - Audit insert: `from('admin_actions').insert({ admin_id, target_user_id, action, detail })`; on error redirect `?error=audit_failed`.

- [ ] **Step 1: Write the failing pure tests.** `parseGrant` with months `'3'`, reason `'  beta '` → `{ok:true, months:3, reason:'beta'}`; months `'0'`, `'37'`, `'2.5'`, `'abc'` → `{ok:false}`; reason `''` or 121 chars → `{ok:false}`; userId `'x'` → `{ok:false}`. `parseSuspend` reason 200 chars ok, 201 not, blank not. `canSuspend(A, A, A)` → `'self'`; `canSuspend(A, B, \`${A},${B}\`)` → `'target_admin'`; `canSuspend(A, C, A)` → `null`. `adminMessage('granted')` → `'Plus regalado.'`; `adminMessage('<script>')` → `null`.
- [ ] **Step 2: Write the failing action tests.**
  - For each of the four actions: non-admin `getUser` → rejects `NEXT_NOT_FOUND`, and `rpc`, `updateUserById` and the `admin_actions` insert are not called.
  - `grantPlus` (months `'3'`, reason `'beta'`, profile `{username:'pau', deleted_at:null}`) → `rpc('grant_plus', {p_username:'pau', p_months:3, p_reason:'beta'})`, insert `{admin_id: ADMIN, target_user_id: ID, action:'grant_plus', detail:'3 meses: beta'}`, rejects `NEXT_REDIRECT:/admin/usuarios/<ID>?ok=granted`.
  - `grantPlus` for a deleted profile → `?error=deleted`, rpc not called.
  - `revokePlusGrant` with a grant whose `user_id` is another user → `?error=not_found`, rpc not called.
  - `suspendUser` with `userId = ADMIN` (the actor) → `?error=self`; with a second allowlisted id → `?error=target_admin`; neither calls `updateUserById`.
  - `suspendUser` happy path → `updateUserById(ID, { ban_duration: '876000h' })`, then `rpc('admin_revoke_sessions', { p_user: ID })`, then the insert, in that order (`mock.invocationCallOrder`), → `?ok=suspended`.
  - `unsuspendUser` with `deleted_at` set → `?error=deleted`, `updateUserById` not called; happy path → `{ ban_duration: 'none' }` → `?ok=unsuspended`.
  - `updateUserById` resolving `{ error: {message:'x'} }` → `?error=failed` and no insert.
  - Insert resolving `{ error: {message:'x'} }` after a successful grant → `?error=audit_failed` and the rpc **was** called once.
- [ ] **Step 3: Run** `pnpm vitest run tests/unit/admin-actions-pure.test.ts tests/unit/admin-user-actions.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement.** On the ficha: show the flash from `adminMessage(sp.ok ?? sp.error)` (green-neutral vs error styling as the builder sees fit); forms with a hidden `userId`: "Regalar Plus" (`months` number input `min=1 max=36`, `reason` `maxLength=120`, hidden when deleted); per active grant "Revocar" (hidden `grantId`); "Suspender" (`reason` `maxLength=200`) shown only when state is `activa` and `canSuspend(...) === null`; "Reactivar" shown only when state is `suspendida`. In `delete-account-deps.ts`, extend the `purgeSocial` comment: `admin_actions`, `plus_grants` and `subscription_entitlements` are kept on purpose (owner audit and billing).
- [ ] **Step 5: Run** the same command, then `pnpm vitest run` and `pnpm tsc --noEmit -p .`. Expected: PASS. Manual on `pnpm dev`: gift 1 month to a test user (shows in Regalos and in Resumen's recent actions), revoke it, suspend (the user's next request lands signed out), reactivate.
- [ ] **Step 6: Commit** `feat(admin): add plus gifts and suspension with an audit log`.

### Task 6: Suscripciones

**Files:**
- Create: `src/lib/admin/subscriptions.ts`, `src/app/(app)/admin/suscripciones/page.tsx`
- Test: `tests/unit/admin-subscriptions.test.ts`

**Interfaces:**
- Consumes: Task 2 helpers.
- Produces:
  - `ENTITLEMENT_STATUSES = ['active','canceling','grace_period','on_hold','paused','expired','revoked'] as const` (the table's check constraint) and `type EntitlementStatus`.
  - `ENTITLEMENT_STATUS_LABEL: Record<EntitlementStatus, string>` = Activa, Cancelando, Periodo de gracia, En espera, Pausada, Vencida, Revocada.
  - `parseStatusFilter(sp: Record<string, string | string[] | undefined>): EntitlementStatus | null`
  - `withUsernames<T extends { user_id: string }>(rows: T[], profiles: { id: string; username: string }[]): (T & { username: string | null })[]`

- [ ] **Step 1: Write the failing tests.** `parseStatusFilter({status:'grace_period'})` → `'grace_period'`; `{status:'x'}` → `null`; `{status:['expired','active']}` → `'expired'`; `{}` → `null`. `withUsernames([{user_id:'a'},{user_id:'b'}], [{id:'a', username:'pau'}])` → usernames `['pau', null]`, order preserved.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/admin-subscriptions.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the page: `requireAdmin()`, `AdminNav current="suscripciones"`, status chips (Todas + the 7 statuses, hrefs `/admin/suscripciones?status=…`), `subscription_entitlements` (`user_id, plan, status, expires_at, updated_at`, filtered when a status is set, `order('expires_at')`, limit 500) and active `plus_grants` (`id, user_id, expires_at, reason`, `revoked_at is null`, `expires_at > now`, `order('expires_at')`, limit 500), then one `profiles` read for all user ids. Rows link to `/admin/usuarios/<user_id>`. Empty states "Sin suscripciones." and "Sin regalos activos.".
- [ ] **Step 4: Run** `pnpm vitest run tests/unit/admin-subscriptions.test.ts` and `pnpm tsc --noEmit -p .`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): add subscriptions page`.

### Task 7: Ship (requires the user's OK before starting)

- [ ] Ask the user for an explicit go-ahead. Do nothing below without it.
- [ ] Apply `20261209220000_admin_panel.sql` to production (`xhjgybtyfkfixkrzlfmx`) by pasting it into the Supabase dashboard SQL Editor. Verify `select public.admin_stats()` returns the 10 keys (run as the dashboard's postgres role) and `select has_function_privilege('authenticated','public.admin_search_users(text)','EXECUTE')` is `false`.
- [ ] Push `feat/admin-panel` (or merge to `main` as the user prefers). When the deploy is live, check as the owner that `/admin`, `/admin/usuarios`, a ficha and `/admin/suscripciones` render, and as a normal account that `/admin/usuarios` 404s.
