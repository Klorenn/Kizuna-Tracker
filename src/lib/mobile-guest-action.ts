import "server-only";
import { redirectPath } from "@/lib/mobile-action-wire";
import { createGuestClient } from "@/lib/supabase/request-client";
import { runWithClient } from "@/lib/supabase/request-context";
import { readJson, respond } from "@/lib/widget-http";

/**
 * Runs a signed-out web action (sign-up, recovery) for the native app and answers with its result plus the session it
 * opened, if any: the web keeps that session in cookies, the app in its encrypted storage.
 */
export async function guestAction(request: Request, run: (body: Record<string, unknown>) => Promise<unknown>): Promise<Response> {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") return respond({ status: 415, body: { ok: false, error: "unsupported_media_type" } });
  const body = await readJson(request);
  if (!body || typeof body !== "object") return respond({ status: 400, body: { ok: false, error: "invalid_body" } });
  const client = createGuestClient();
  let value: unknown = null;
  let redirect: string | null = null;
  try {
    value = await runWithClient(client, () => run(body as Record<string, unknown>));
  } catch (e) {
    redirect = redirectPath(e);
    if (redirect === null) return respond({ status: 503, body: { ok: false, error: "unavailable" } });
  }
  const { data } = await client.auth.getSession();
  const s = data.session;
  const session = s ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at ?? 0 } : null;
  return respond({ status: 200, body: { ok: true, value, redirect, session } });
}
