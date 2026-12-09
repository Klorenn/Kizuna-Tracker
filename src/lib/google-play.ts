import "server-only";
import { GoogleAuth } from "google-auth-library";
import { createHash } from "node:crypto";

export const PLAY_PLUS_PRODUCT_ID = "kizuna_plus";
export const PLAY_PLUS_PLANS = { monthly: "monthly", annual: "annual" } as const;
export type PlusPlan = keyof typeof PLAY_PLUS_PLANS;

/** A failure retrying can never fix (wrong account, unknown product, purchase unknown to Play). */
export class PermanentPlayError extends Error {}

export type PlaySubscription = {
  subscriptionState?: string;
  acknowledgementState?: string;
  linkedPurchaseToken?: string;
  externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string };
  lineItems?: Array<{
    productId?: string;
    expiryTime?: string;
    offerDetails?: { basePlanId?: string };
  }>;
};

export function hashPlayToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function obfuscatedPlayAccountId(userId: string): string {
  return createHash("sha256").update(`kizuna:${userId}`).digest("hex");
}

export function playPlan(value: unknown): PlusPlan | null {
  return value === "monthly" || value === "annual" ? value : null;
}

export function playPackageName(): string {
  return process.env.GOOGLE_PLAY_PACKAGE_NAME?.trim() || "com.kizunatracker.app";
}

function googlePlayAuth() {
  const raw = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("Google Play service account is not configured");
  const credentials = JSON.parse(raw) as { client_email?: string; private_key?: string };
  if (!credentials.client_email || !credentials.private_key) throw new Error("Google Play service account is invalid");
  return new GoogleAuth({ credentials, scopes: ["https://www.googleapis.com/auth/androidpublisher"] });
}

async function playAccessToken(): Promise<string> {
  const client = await googlePlayAuth().getClient();
  const { token } = await client.getAccessToken();
  if (!token) throw new Error("Google Play access token could not be created");
  return token;
}

const PLAY_API = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications";

export async function getPlaySubscription(token: string, fetcher: typeof fetch = fetch): Promise<PlaySubscription> {
  const accessToken = await playAccessToken();
  const packageName = encodeURIComponent(playPackageName());
  const purchaseToken = encodeURIComponent(token);
  const response = await fetcher(`${PLAY_API}/${packageName}/purchases/subscriptionsv2/tokens/${purchaseToken}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!response.ok) {
    const message = `Google Play verification failed (${response.status})`;
    if ([400, 404, 410].includes(response.status)) throw new PermanentPlayError(message);
    throw new Error(message);
  }
  return (await response.json()) as PlaySubscription;
}

/** Google refunds subscriptions that are not acknowledged within 3 days. */
export async function acknowledgePlaySubscription(token: string, fetcher: typeof fetch = fetch): Promise<void> {
  const accessToken = await playAccessToken();
  const packageName = encodeURIComponent(playPackageName());
  const response = await fetcher(
    `${PLAY_API}/${packageName}/purchases/subscriptions/${PLAY_PLUS_PRODUCT_ID}/tokens/${encodeURIComponent(token)}:acknowledge`,
    { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: "{}", cache: "no-store" },
  );
  if (!response.ok) throw new Error(`Google Play acknowledge failed (${response.status})`);
}

export function shouldAcknowledge(data: PlaySubscription): boolean {
  return (
    data.acknowledgementState === "ACKNOWLEDGEMENT_STATE_PENDING" &&
    (data.subscriptionState === "SUBSCRIPTION_STATE_ACTIVE" || data.subscriptionState === "SUBSCRIPTION_STATE_IN_GRACE_PERIOD")
  );
}

export function entitlementFromPlay(data: PlaySubscription, expectedUserId: string, now = Date.now()) {
  const expectedAccountId = obfuscatedPlayAccountId(expectedUserId);
  if (data.externalAccountIdentifiers?.obfuscatedExternalAccountId !== expectedAccountId) return null;
  const item = data.lineItems?.find((line) => line.productId === PLAY_PLUS_PRODUCT_ID);
  const plan = playPlan(item?.offerDetails?.basePlanId);
  const expiresAt = item?.expiryTime ? Date.parse(item.expiryTime) : Number.NaN;
  if (!item || !plan || !Number.isFinite(expiresAt)) return null;

  const playState = data.subscriptionState;
  const accessAllowed =
    expiresAt > now &&
    (playState === "SUBSCRIPTION_STATE_ACTIVE" ||
      playState === "SUBSCRIPTION_STATE_IN_GRACE_PERIOD" ||
      playState === "SUBSCRIPTION_STATE_CANCELED");
  const status =
    playState === "SUBSCRIPTION_STATE_IN_GRACE_PERIOD"
      ? "grace_period"
      : playState === "SUBSCRIPTION_STATE_CANCELED" && expiresAt > now
        ? "canceling"
        : playState === "SUBSCRIPTION_STATE_ON_HOLD"
          ? "on_hold"
          : playState === "SUBSCRIPTION_STATE_PAUSED"
            ? "paused"
            : accessAllowed
              ? "active"
              : playState === "SUBSCRIPTION_STATE_EXPIRED"
                ? "expired"
                : "revoked";

  return { plan, expiresAt: new Date(expiresAt).toISOString(), status, accessAllowed };
}
