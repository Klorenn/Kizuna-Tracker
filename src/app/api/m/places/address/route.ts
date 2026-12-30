import { requireUser } from "@/lib/mobile-auth";
import { addressAt } from "@/lib/places";
import { verifyJwt } from "@/lib/supabase/bearer";
import { respond } from "@/lib/widget-http";

export const dynamic = "force-dynamic";

/** The address of a saved place, for the app. Query: lat, lng. Body: { address: string | null }. */
export async function GET(request: Request) {
  const auth = await requireUser(request.headers, { verify: verifyJwt });
  if (!auth.ok) return respond({ status: 401, body: { error: "not_authenticated" } });
  const params = new URL(request.url).searchParams;
  return respond({ status: 200, body: { address: await addressAt(Number(params.get("lat")), Number(params.get("lng"))) } });
}
