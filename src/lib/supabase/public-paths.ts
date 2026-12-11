// /api/cron/* authenticate with their own bearer secret (pg_cron has no session).
// /api/m/* authenticate with a Supabase bearer JWT (getClaims); /auth/native-handoff with a one-time token_hash.
// /api/client-errors takes anonymous error reports (rate limited, always 204, user id only from the cookie session).
// /api/widget/* authenticate with their own bearer token (kzw_...), not a cookie session.
// /api/play/* authenticate themselves: subscription/verify with a Supabase bearer JWT, rtdn with the Pub/Sub OIDC token
// (Pub/Sub push does not follow redirects, so a /login redirect would drop every notification).
// /eliminar-cuenta is static; Google Play requires an account-deletion URL that works without a session.
// /beta is static: the shareable link to join the Play closed test, opened by people who have no account yet.
const PUBLIC_PREFIXES = ["/bienvenida", "/login", "/registro", "/recuperar", "/legal", "/invite", "/u", "/eliminar-cuenta", "/beta", "/api/cron", "/api/health", "/api/client-errors", "/api/widget", "/api/m", "/api/play", "/auth/native-handoff", "/auth/recover", "/serwist"];

/**
 * The one public page under a new prefix: a group invitation, "/g/" and 8 characters of the code
 * alphabet (no 0, 1, I, O) in either case, with at most one hyphen after the fourth. Nothing under /grupos is public.
 */
const GROUP_INVITE_PATH = /^\/g\/[2-9A-HJ-NP-Za-hj-np-z]{4}-?[2-9A-HJ-NP-Za-hj-np-z]{4}$/;
/**
 * A friend invitation: `invites.code` is `encode(gen_random_bytes(9), 'hex')` (migration 0001), 18 lower-case hex characters. Accepts
 * 3 to 32 of them, and nothing else: no dot segment, no slash, query, fragment, control character or long value.
 */
const FRIEND_INVITE_NEXT = /^\/invite\/[0-9a-f]{3,32}$/;
/** What a login may return to: only the canonical form (the page redirects the variants to it). */
const GROUP_INVITE_NEXT = /^\/g\/[2-9A-HJ-NP-Z]{8}$/;
/**
 * The admin panel itself: entering /admin signed out lands on the admin login and must come back
 * here after signing in. Only the known sections (optionally one user id) are accepted; a signed-in
 * non-admin still gets the panel's 404, so this leaks nothing.
 */
const ADMIN_NEXT = /^\/admin(?:\/(?:usuarios|suscripciones|reportes|errores|ajustes)(?:\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?)?$/;

/** A public group invitation path (the shape rule above). */
export function isGroupInvitePath(path: string): boolean {
  return GROUP_INVITE_PATH.test(path);
}

export function isPublicPath(path: string): boolean {
  if (path === "/robots.txt") return true; // exact match, served by src/app/robots.ts
  if (GROUP_INVITE_PATH.test(path)) return true;
  if (path.startsWith("/@")) return true;
  return PUBLIC_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}

/** Post-login return target: only same-origin /invite/<code>, a group invitation, /@usuario or the admin panel, else "/". */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || next.startsWith("//") || next.includes("\\")) return "/";
  if (FRIEND_INVITE_NEXT.test(next)) return next;
  if (GROUP_INVITE_NEXT.test(next)) return next;
  if (/^\/@[a-z0-9_]{3,20}$/.test(next)) return next;
  if (ADMIN_NEXT.test(next)) return next;
  return "/";
}
