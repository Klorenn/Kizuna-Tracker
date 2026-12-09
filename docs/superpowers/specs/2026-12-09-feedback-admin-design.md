# Feedback button + /admin panel — design

## Intent
Any signed-in user can report a problem or request a feature from inside Kizuna. The owner reviews and triages everything from an owner-only /admin panel. The Android app is a WebView over the web app, so building it on the web covers both.

## Goals
- Ajustes gets a new section, "Ayuda", with a row "Reportar un problema o sugerir algo". The row links to /perfil/comentarios.
- The form has a kind (Problema | Idea) and a body (10–2000 chars, trimmed). The client and the user id are captured automatically: ua kind (native app or web) and release.
- Under the form, "Tus envíos" lists the user's own submissions with their status.
- /admin is a home page linking to Reportes and Errores.
- /admin/reportes lists feedback, filtered by kind and status. The owner moves each item through nuevo → visto → hecho | descartado.

## Non-goals (v1)
Screenshots or attachments. Email or push notification to the owner. Replies to the user. Anonymous (signed-out) feedback.

## Constraints
- UI copy is Latin American Spanish with tú.
- Admin gate: reuse `isAdminUser(user.id, process.env.ADMIN_USER_IDS)` from `src/lib/client-errors/admin.ts`. Non-admins get `notFound()`. The admin pages read and write through `createAdminClient()` (service role).
- Rate limit: max 10 submissions per user per rolling 24h, enforced in the database (not only in the client).
- Strict TDD.

## Approaches
- **A. Own Supabase table + /admin pages (chosen).** Data lives in our DB, statuses are tracked, and it matches the existing /admin/errores pattern.
- B. Email each report via Brevo. Rejected: no panel and no status.
- C. Create GitHub issues. Rejected: exposes the repo and mixes users with the dev workflow.

## Data
Table `public.feedback`:
- `id uuid pk default gen_random_uuid()`
- `user_id uuid not null references auth.users on delete cascade` (account deletion is a soft delete, so the cascade never fires; rows are purged by the delete-account flow, `purgeSocial`)
- `kind text check in ('bug','idea')`
- `body text check length 10..2000`
- `status text not null default 'nuevo' check in ('nuevo','visto','hecho','descartado')`
- `client text` (ua kind), `release text null`
- `created_at timestamptz default now()`, `updated_at timestamptz`

Users write through the security-definer RPC `submit_feedback(p_kind, p_body, p_client, p_release) returns uuid`, and it enforces the rate limit. Access rules:
- authenticated users have no direct insert grant;
- they may select only their own rows (RLS);
- status changes happen only through the service role.

## Left to the builder
Component structure, the exact filter UI, and whether status changes use a server action per row or a select plus submit. The design follows the existing ListSection, ListRow and Button components.
