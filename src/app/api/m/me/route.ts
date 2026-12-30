import { ensureAdminPlus } from "@/lib/admin/admin-plus";
import { isAdminUser } from "@/lib/client-errors/admin";
import { requireUser } from "@/lib/mobile-auth";
import { verifyJwt } from "@/lib/supabase/bearer";
import { respond } from "@/lib/widget-http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Whether the caller is an owner of the app (ADMIN_USER_IDS lives only on the server). Admins always have Plus. */
export async function GET(request: Request) {
  const auth = await requireUser(request.headers, { verify: verifyJwt });
  if (!auth.ok) return respond({ status: 401, body: { ok: false, error: "unauthorized" } });
  const admin = isAdminUser(auth.userId, process.env.ADMIN_USER_IDS);
  if (admin) await ensureAdminPlus(auth.userId);
  return respond({ status: 200, body: { ok: true, admin } });
}
