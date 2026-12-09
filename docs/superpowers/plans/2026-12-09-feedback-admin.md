# Feedback + /admin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Signed-in users can send a bug report or an idea from Ajustes, and the owner triages them at /admin/reportes.

**Architecture:** A new `public.feedback` table, written only through the security-definer RPC `submit_feedback`, which also enforces the rate limit. Pure validation and parsing live in `src/lib/feedback/`. The user page is `/perfil/comentarios`, a server component with a server action. The admin pages under `/admin` are gated by `isAdminUser`, and they read and write with the service-role client.

**Tech Stack:** Next.js App Router, Supabase (Postgres, RLS, pgTAP), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-feedback-admin-design.md`

## Global Constraints
- UI copy is Latin American Spanish with tú, never voseo.
- kind ∈ {`bug`, `idea`}; status ∈ {`nuevo`, `visto`, `hecho`, `descartado`}, default `nuevo`.
- The body is trimmed, then must be 10–2000 chars.
- Rate limit: at most 10 rows per user in the last 24h. The 11th insert raises `feedback_rate_limited`.
- Admin gate: `isAdminUser(user.id, process.env.ADMIN_USER_IDS)`, otherwise `notFound()`. **Every admin server action re-checks the gate**, because server actions are public POST endpoints.
- Client: `parseUa(userAgent)` from `src/lib/client-errors/payload.ts` returns `client = uaKind`. When the app is native, `release = appVersion`.
- Never run `next build`. Never commit `.cursor/`, `.playwright-mcp/`, `.pnpm-store/` or `loot-ceremony/`. Use conventional commits with no AI attribution.

## Review Focus
1. A whitespace-only body, or one that is 10 chars only with padding, is rejected (trim happens before the length check, both in TS and in SQL).
2. The 11th submission in 24h shows the user "Llegaste al límite de envíos por hoy. Intenta mañana." and does not crash.
3. A non-admin POSTs directly to the admin status action, and nothing changes.
4. A forged status or kind value (for example `status=borrado`) is rejected before the DB call.
5. User A never sees user B's feedback in "Tus envíos" (RLS select-own).

---

### Task 1: Database: table, RLS, RPC

**Files:**
- Create: `supabase/migrations/20261209200000_feedback.sql`
- Test: `supabase/tests/feedback.test.sql` (pgTAP, same style as `supabase/tests/subscriptions.test.sql`)

**Interfaces:**
- Produces:
  - `public.feedback(id, user_id, kind, body, status, client, release, created_at, updated_at)`;
  - `public.submit_feedback(p_kind text, p_body text, p_client text, p_release text) returns uuid`, executable by `authenticated` only. It uses `auth.uid()` and raises `not_authenticated` when there is no user and `feedback_rate_limited` on the 11th insert. It stores the trimmed body.

- [ ] **Step 1: Write the failing pgTAP test.** It asserts:
  - RLS is enabled;
  - `authenticated` has SELECT and no INSERT, UPDATE or DELETE on the table;
  - `anon` has no EXECUTE on the RPC;
  - as user 1 (`set local role authenticated; set local request.jwt.claims = '{"sub":"…"}'`), 10 calls succeed and the 11th `throws_ok(..., 'feedback_rate_limited')`;
  - a body `'   short   '` throws (check violation);
  - a kind of `'spam'` throws;
  - user 2 selects 0 rows of user 1;
  - the stored body has no surrounding spaces.
- [ ] **Step 2: Run it** with `supabase test db` (needs the local stack: `supabase start`). Expected: FAIL, because the relation does not exist.
- [ ] **Step 3: Write the migration.**
  - Columns and checks follow the spec, plus `check (char_length(btrim(body)) between 10 and 2000)`.
  - Add an index on `(user_id, created_at desc)`.
  - Revoke all from anon and authenticated, then grant select to authenticated and all to service_role.
  - Add the policy `feedback_read_own` on `user_id = (select auth.uid())`.
  - The RPC is `security definer set search_path = ''`. It counts rows from the last 24h for the uid, raises when the count is ≥ 10, then inserts `btrim(p_body)`.
  - Revoke execute from public and anon, and grant it to authenticated.
- [ ] **Step 4: Run** `supabase test db`. Expected: all feedback tests PASS.
- [ ] **Step 5: Commit** with `feat(feedback): add feedback table and submit_feedback rpc`.

### Task 2: Pure validation and parsing

**Files:**
- Create: `src/lib/feedback/feedback.ts`
- Test: `tests/unit/feedback.test.ts`

**Interfaces:**
- Produces:
  - `type FeedbackKind = 'bug' | 'idea'` and `type FeedbackStatus = 'nuevo' | 'visto' | 'hecho' | 'descartado'`.
  - `FEEDBACK_KIND_LABEL: Record<FeedbackKind,string>` = `{bug:'Problema', idea:'Idea'}` and `FEEDBACK_STATUS_LABEL` = `{nuevo:'Nuevo', visto:'Visto', hecho:'Hecho', descartado:'Descartado'}`.
  - `parseFeedbackInput(kind: unknown, body: unknown): {ok:true; kind:FeedbackKind; body:string} | {ok:false; error:string}`
  - `isFeedbackStatus(v: unknown): v is FeedbackStatus`
  - `feedbackErrorMessage(dbMessage: string | undefined): string`
  - `parseReportFilters(sp: Record<string,string|string[]|undefined>): {kind: FeedbackKind | null; status: FeedbackStatus | null}`

- [ ] **Step 1: Write the failing tests.**
  - `parseFeedbackInput('bug','  hola mundo!  ')` returns ok with body `'hola mundo!'`.
  - `parseFeedbackInput('idea','   corto   ')` returns `{ok:false, error:'Escribe al menos 10 caracteres.'}`.
  - A body of 2001 chars returns error `'Máximo 2000 caracteres.'`.
  - `parseFeedbackInput('spam','x'.repeat(20))` returns error `'Elige si es un problema o una idea.'`.
  - `isFeedbackStatus('borrado') === false`.
  - `feedbackErrorMessage('... feedback_rate_limited ...') === 'Llegaste al límite de envíos por hoy. Intenta mañana.'`. Any other message returns `'No pudimos enviarlo. Intenta de nuevo.'`.
  - `parseReportFilters({kind:'idea', status:'x'})` returns `{kind:'idea', status:null}`.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/feedback.test.ts`. Expected: FAIL, because the module is missing.
- [ ] **Step 3: Implement** in `src/lib/feedback/feedback.ts`.
- [ ] **Step 4: Run the same command.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(feedback): add input validation and labels`.

### Task 3: User page, form, and Ajustes entry

**Files:**
- Create: `src/app/(app)/perfil/comentarios/page.tsx`, `src/app/(app)/perfil/comentarios/actions.ts`, `src/app/(app)/perfil/comentarios/FeedbackForm.tsx` (client, `useActionState`)
- Modify: `src/app/(app)/perfil/ajustes/page.tsx`, adding a `ListSection id="ajustes-ayuda" label="Ayuda"` before "Legal" with a `ListRow href="/perfil/comentarios" label="Reportar un problema o sugerir algo" chevron` and a Phosphor icon (`ChatCircleText`)
- Test: `tests/unit/feedback-action.test.ts`

**Interfaces:**
- Consumes: from Task 2, `parseFeedbackInput` and `feedbackErrorMessage`; from Task 1, the RPC `submit_feedback`.
- Produces: `submitFeedback(prev: FeedbackFormState, formData: FormData): Promise<FeedbackFormState>`, where `type FeedbackFormState = {status:'idle'|'ok'|'error'; message?: string}`.

- [ ] **Step 1: Write the failing test.** Mock `@/lib/supabase/server` and `next/headers`. Check four cases:
  - an invalid body returns `{status:'error', message:'Escribe al menos 10 caracteres.'}` and the RPC is not called;
  - a valid input calls `rpc('submit_feedback', {p_kind:'bug', p_body:'…', p_client:'native', p_release:'1.1.4'})` when the UA is native 1.1.4, and returns `{status:'ok', message:'¡Gracias! Lo recibimos.'}`;
  - an RPC error `feedback_rate_limited` returns the rate-limit message;
  - `revalidatePath('/perfil/comentarios')` is called on ok.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/feedback-action.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the action, the page and the form.**
  - The page loads the user's last 20 rows (`select id, kind, body, status, created_at order by created_at desc limit 20`) through the user's server client, so RLS applies.
  - It renders the form, then "Tus envíos", with the kind label, a status chip, the date and the body.
  - The form has two radio options, Problema and Idea, plus a textarea with `maxLength={2000}`, a character counter and a submit button "Enviar". It resets on ok.
  - Use the existing `Button` and `ListSection` primitives and the shell styles of the other perfil pages.
- [ ] **Step 4: Run** `pnpm vitest run tests/unit/feedback-action.test.ts` and `pnpm tsc --noEmit -p .`. Expected: PASS and no type errors.
- [ ] **Step 5: Commit** with `feat(feedback): let users report problems and send ideas from ajustes`.

### Task 4: Admin home and reports triage

**Files:**
- Create: `src/app/(app)/admin/page.tsx` (links to `/admin/reportes` and `/admin/errores`, showing a count of `nuevo` feedback), `src/app/(app)/admin/reportes/page.tsx`, `src/app/(app)/admin/reportes/actions.ts`
- Test: `tests/unit/admin-feedback-action.test.ts`

**Interfaces:**
- Consumes: from Task 2, `isFeedbackStatus`, `parseReportFilters` and the labels; `isAdminUser`; `createAdminClient`.
- Produces: `setFeedbackStatus(formData: FormData): Promise<void>`, which reads the fields `id` and `status`.

- [ ] **Step 1: Write the failing test.**
  - A non-admin user (ADMIN_USER_IDS without their id) calls `setFeedbackStatus`, and the admin client's `update` is never called.
  - An admin with `status='borrado'` does not trigger `update`.
  - An admin with `status='hecho'` triggers `update({status:'hecho', updated_at: expect.any(String)}).eq('id', id)` and `revalidatePath('/admin/reportes')`.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/admin-feedback-action.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the pages.** Both pages run the gate like `src/app/(app)/admin/errores/page.tsx` and set `dynamic = 'force-dynamic'` and robots noindex.
  - Reportes reads `feedback` through the admin client, joined with `profiles(username)`, filtered by `parseReportFilters(searchParams)`, newest first, limit 500.
  - The filters are plain links (`?kind=&status=`).
  - Each item shows the kind, the @username, the date, the client and release, the body, and a small form with a status `<select>` plus a "Guardar" button posting to `setFeedbackStatus`.
- [ ] **Step 4: Run** `pnpm vitest run tests/unit/admin-feedback-action.test.ts`, `pnpm vitest run`, and `pnpm tsc --noEmit -p .`. Expected: all PASS.
- [ ] **Step 5: Commit** with `feat(admin): add admin home and feedback triage`.

### Task 5: Ship

- [ ] Apply the migration to production (`xhjgybtyfkfixkrzlfmx`) by pasting the migration into the Supabase dashboard SQL Editor (the MCP has no permission). Verify: `select count(*) from public.feedback` returns 0.
- [ ] Push to `origin/main`. When the deploy is live, check that `/perfil/comentarios` renders while signed in, and that `/admin` returns 404 when signed out.
