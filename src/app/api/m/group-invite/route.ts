import { normalizeInviteCode } from "@/domain/groups";
import { loadInviteFine } from "@/lib/groups-invite-fine";
import { lookupInvite, pageInviteKey, PAGE_LIMIT } from "@/lib/groups-invite-server";
import { requireUser } from "@/lib/mobile-auth";
import { skipRateLimit } from "@/lib/rate-limit-mode";
import { clientIp } from "@/lib/request-ip";
import { verifyJwt } from "@/lib/supabase/bearer";
import { respond } from "@/lib/widget-http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * What `/g/<code>` shows, for the native app: the preview (never member names), the group's id when the owner of the
 * bearer JWT is already in it, and the fine in force. Same lookup and same limiter key as the page, so wrong guesses here
 * and there share one count. A code that is not valid is a null invite, never an error.
 */
export async function GET(request: Request) {
  const auth = await requireUser(request.headers, { verify: verifyJwt });
  if (!auth.ok) return respond({ status: 401, body: { ok: false, error: "unauthorized" } });
  const none = { status: 200, body: { ok: true, invite: null } } as const;
  const code = normalizeInviteCode(new URL(request.url).searchParams.get("code"));
  if (code === null) return respond(none);
  const ip = clientIp(request.headers);
  const found = await lookupInvite({ code, viewerId: auth.userId, key: skipRateLimit(ip) ? null : pageInviteKey(ip), ...PAGE_LIMIT });
  if (found.kind === "blocked") return respond({ status: 429, body: { ok: false, error: "too_many" }, retryAfter: PAGE_LIMIT.windowSeconds });
  if (found.kind === "failed") return respond({ status: 503, body: { ok: false, error: "unavailable" } });
  if (found.kind === "gone") return respond(none);
  const { preview, memberGroupId } = found.data;
  const fine = memberGroupId === null && !preview.full ? await loadInviteFine(code) : null;
  return respond({ status: 200, body: { ok: true, invite: { preview, memberGroupId, fine } } });
}
