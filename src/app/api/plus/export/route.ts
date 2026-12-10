import { NextResponse } from "next/server";
import { requireUser } from "@/lib/mobile-auth";
import { CSV_HEADERS } from "@/lib/checkin-export";
import { loadCheckinExportCsv } from "@/lib/checkin-export-data";
import { loadPlusAccess } from "@/lib/subscription-access";
import { createBearerClient, verifyJwt } from "@/lib/supabase/bearer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Export only the signed-in user's completed check-ins, never photos or another member's shared activity. */
export async function GET(request: Request) {
  const auth = await requireUser(request.headers, { verify: verifyJwt });
  if (!auth.ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const jwt = /^Bearer\s+([^\s]+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!jwt) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = createBearerClient(jwt);

  const plus = await loadPlusAccess(db);
  if (plus.error) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  if (!plus.hasPlus) return NextResponse.json({ error: "plus_required" }, { status: 403 });

  try {
    return new Response(await loadCheckinExportCsv(db, auth.userId), { status: 200, headers: CSV_HEADERS });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
