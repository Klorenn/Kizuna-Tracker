import { NextResponse } from "next/server";
import { getPlaySubscription, PermanentPlayError, PLAY_PLUS_PRODUCT_ID } from "@/lib/google-play";
import { requireUser } from "@/lib/mobile-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyJwt } from "@/lib/supabase/bearer";
import { acknowledgeIfPending } from "@/lib/play-ack";
import { PlayTokenAlreadyLinkedError, savePlaySubscription } from "@/lib/play-subscription-repo";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The purchase token is sent only to the authenticated server and is never returned or stored in plaintext. */
export async function POST(request: Request) {
  const auth = await requireUser(request.headers, { verify: verifyJwt });
  if (!auth.ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") {
    return NextResponse.json({ error: "unsupported_media_type" }, { status: 415 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  const input = body as Record<string, unknown>;
  const purchaseToken = typeof input.purchaseToken === "string" ? input.purchaseToken : "";
  if (purchaseToken.length < 16 || purchaseToken.length > 4096 || input.productId !== PLAY_PLUS_PRODUCT_ID) {
    return NextResponse.json({ error: "invalid_purchase" }, { status: 400 });
  }

  try {
    const verified = await getPlaySubscription(purchaseToken);
    const db = createAdminClient();
    const saved = await savePlaySubscription(db, auth.userId, purchaseToken, verified);
    await acknowledgeIfPending(purchaseToken, verified);
    return NextResponse.json({ ok: true, active: saved.active, expiresAt: saved.entitlement.expiresAt });
  } catch (error) {
    if (error instanceof PlayTokenAlreadyLinkedError) return NextResponse.json({ error: "purchase_already_linked" }, { status: 409 });
    if (error instanceof PermanentPlayError) return NextResponse.json({ error: "purchase_not_verified" }, { status: 409 });
    return NextResponse.json({ error: "verification_unavailable" }, { status: 503 });
  }
}
