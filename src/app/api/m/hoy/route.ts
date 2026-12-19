import { requireUser } from "@/lib/mobile-auth";
import { loadHoySnapshot } from "@/lib/hoy-mobile-snapshot";
import { createBearerClient, verifyJwt } from "@/lib/supabase/bearer";
import { respond } from "@/lib/widget-http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Native Hoy snapshot: same data as the web Hoy, authenticated by bearer JWT. */
export async function GET(request: Request) {
  const auth = await requireUser(request.headers, { verify: verifyJwt });
  if (!auth.ok) return respond({ status: 401, body: { ok: false, error: "unauthorized" } });
  try {
    const snapshot = await loadHoySnapshot(createBearerClient(auth.jwt), auth.userId);
    if (!snapshot) return respond({ status: 503, body: { ok: false, error: "unavailable" } });
    return respond({ status: 200, body: { ok: true, snapshot } });
  } catch {
    return respond({ status: 503, body: { ok: false, error: "unavailable" } });
  }
}
