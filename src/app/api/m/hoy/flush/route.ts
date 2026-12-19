import { requireUser } from "@/lib/mobile-auth";
import { flushHoyOps, isHoyOp } from "@/lib/hoy-mobile-flush";
import { loadHoySnapshot } from "@/lib/hoy-mobile-snapshot";
import type { HoyOp } from "@/lib/hoy-mobile-types";
import { createBearerClient, verifyJwt } from "@/lib/supabase/bearer";
import { respond } from "@/lib/widget-http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BODY = 256_000;
const MAX_OPS = 200;

async function readBody(request: Request): Promise<unknown> {
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Native outbox flush: apply queued ops, then return a fresh snapshot when the queue emptied. */
export async function POST(request: Request) {
  const auth = await requireUser(request.headers, { verify: verifyJwt });
  if (!auth.ok) return respond({ status: 401, body: { ok: false, error: "unauthorized" } });
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") return respond({ status: 415, body: { ok: false, error: "unsupported_media_type" } });
  const body = await readBody(request);
  if (!body || typeof body !== "object") return respond({ status: 400, body: { ok: false, error: "invalid_body" } });
  const rawOps = (body as { ops?: unknown }).ops;
  if (!Array.isArray(rawOps) || rawOps.length > MAX_OPS || !rawOps.every(isHoyOp)) {
    return respond({ status: 400, body: { ok: false, error: "invalid_ops" } });
  }
  const ops = rawOps as HoyOp[];
  try {
    const client = createBearerClient(auth.jwt);
    const result = await flushHoyOps(client, auth.userId, ops);
    const snapshot = result.finished ? await loadHoySnapshot(client, auth.userId) : null;
    return respond({
      status: 200,
      body: { ok: true, finished: result.finished, remaining: result.remaining, snapshot },
    });
  } catch {
    return respond({ status: 503, body: { ok: false, error: "unavailable" } });
  }
}
