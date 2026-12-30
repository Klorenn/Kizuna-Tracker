import { requireUser } from "@/lib/mobile-auth";
import { handleOutingPhoto } from "@/lib/outing-photo-server";
import { verifyJwt } from "@/lib/supabase/bearer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The app's outing photo: the same handler and copy as the web route, authenticated by the bearer JWT. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return handleOutingPhoto(request, id, async () => {
    const auth = await requireUser(request.headers, { verify: verifyJwt });
    return auth.ok ? auth.userId : null;
  });
}
