import { requireUser } from "@/lib/mobile-auth";
import { OUTING_ID, signedOutingPhotos } from "@/lib/outing-photo-server";
import { createBearerClient, verifyJwt } from "@/lib/supabase/bearer";
import { respond } from "@/lib/widget-http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_IDS = 1000;

/** Photo URLs of the person's outings (the bucket is private). Body: { ids }. Answer: { photos: { [id]: url } }. */
export async function POST(request: Request) {
  const auth = await requireUser(request.headers, { verify: verifyJwt });
  if (!auth.ok) return respond({ status: 401, body: { error: "unauthorized" } });
  const body = (await request.json().catch(() => null)) as { ids?: unknown } | null;
  if (!Array.isArray(body?.ids)) return respond({ status: 400, body: { error: "invalid_body" } });
  const ids = [...new Set(body.ids.filter((id): id is string => typeof id === "string" && OUTING_ID.test(id)))].slice(0, MAX_IDS);
  const photos = await signedOutingPhotos(createBearerClient(auth.jwt), ids);
  return respond({ status: 200, body: { photos: Object.fromEntries(photos) } });
}
