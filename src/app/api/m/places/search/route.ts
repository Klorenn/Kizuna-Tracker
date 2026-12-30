import { requireUser } from "@/lib/mobile-auth";
import { placeSearchResponse, searchPlaces } from "@/lib/places";
import { verifyJwt } from "@/lib/supabase/bearer";
import { respond } from "@/lib/widget-http";

export const dynamic = "force-dynamic";

/** The app's place search: the web's, authenticated by the bearer JWT. */
export async function GET(request: Request) {
  const auth = await requireUser(request.headers, { verify: verifyJwt });
  const query = new URL(request.url).searchParams.get("q");
  return respond(await placeSearchResponse(auth.ok ? { userId: auth.userId } : null, query, searchPlaces));
}
