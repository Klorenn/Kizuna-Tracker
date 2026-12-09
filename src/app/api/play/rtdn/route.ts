import { OAuth2Client } from "google-auth-library";
import { NextResponse } from "next/server";
import { getPlaySubscription, hashPlayToken, PermanentPlayError, obfuscatedPlayAccountId, playPackageName, PLAY_PLUS_PRODUCT_ID } from "@/lib/google-play";
import { acknowledgeIfPending } from "@/lib/play-ack";
import { createAdminClient } from "@/lib/supabase/admin";
import { revokePlaySubscription, savePlaySubscription } from "@/lib/play-subscription-repo";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type PlayRtdn = {
  packageName?: string;
  subscriptionNotification?: { purchaseToken?: string; subscriptionId?: string; notificationType?: number };
  voidedPurchaseNotification?: { purchaseToken?: string; orderId?: string; productType?: number };
};

const done = () => new Response(null, { status: 204 });

/** Permanent problem: acknowledge with 2xx so Pub/Sub stops retrying, and leave a trace in the logs. */
function dropPermanent(reason: string, error?: unknown) {
  console.error(`play rtdn dropped: ${reason}`, error ?? "");
  return done();
}

/** Google Pub/Sub OIDC push: verify identity, then fetch the authoritative subscription state from Play. */
export async function POST(request: Request) {
  const expectedAudience = process.env.PLAY_PUBSUB_AUDIENCE?.trim();
  const expectedEmail = process.env.PLAY_PUBSUB_SERVICE_ACCOUNT_EMAIL?.trim();
  const match = /^Bearer\s+([^\s]+)$/i.exec(request.headers.get("authorization") ?? "");
  if (!expectedAudience || !expectedEmail || !match) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    const ticket = await new OAuth2Client().verifyIdToken({ idToken: match[1], audience: expectedAudience });
    const claims = ticket.getPayload();
    if (claims?.email !== expectedEmail || claims.email_verified !== true) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
  } catch {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    let notice: PlayRtdn;
    try {
      const body = (await request.json()) as { message?: { data?: string } };
      const encoded = body.message?.data;
      if (!encoded || encoded.length > 24_000) return dropPermanent("missing or oversized message");
      notice = JSON.parse(Buffer.from(encoded, "base64").toString("utf8")) as PlayRtdn;
    } catch (error) {
      return dropPermanent("malformed message", error);
    }
    if (!notice || notice.packageName !== playPackageName()) return dropPermanent("wrong package");

    const db = createAdminClient();

    const voided = notice.voidedPurchaseNotification;
    if (voided?.purchaseToken) {
      // Refund/chargeback: revoke access. Unknown token (never linked to an account) is a no-op.
      await revokePlaySubscription(db, hashPlayToken(voided.purchaseToken));
      return done();
    }

    const purchase = notice.subscriptionNotification;
    if (!purchase?.purchaseToken || purchase.subscriptionId !== PLAY_PLUS_PRODUCT_ID) return done();

    const ownerOf = async (token: string) => {
      const { data, error } = await db
        .from("google_play_subscription_tokens")
        .select("user_id")
        .eq("token_hash", hashPlayToken(token))
        .maybeSingle();
      if (error) throw error;
      return data?.user_id as string | undefined;
    };

    const verified = await getPlaySubscription(purchase.purchaseToken);
    let userId = await ownerOf(purchase.purchaseToken);
    if (!userId) {
      // New token from a plan change/resubscribe in the Play Store: resolve the owner via the token it replaces.
      const linked = verified.linkedPurchaseToken;
      userId = linked ? await ownerOf(linked) : undefined;
      if (!userId) return dropPermanent("unknown purchase token without a known linked token");
      const obfuscated = verified.externalAccountIdentifiers?.obfuscatedExternalAccountId;
      if (obfuscated && obfuscated !== obfuscatedPlayAccountId(userId)) {
        return dropPermanent("linked token owner does not match the obfuscated account id");
      }
    }
    await savePlaySubscription(db, userId, purchase.purchaseToken, verified);
    await acknowledgeIfPending(purchase.purchaseToken, verified);
    return done();
  } catch (error) {
    if (error instanceof PermanentPlayError) return dropPermanent("permanent error", error);
    console.error("play rtdn transient failure", error);
    return NextResponse.json({ error: "notification_unavailable" }, { status: 503 });
  }
}
