import { NextResponse } from "next/server";
import { CSV_HEADERS } from "@/lib/checkin-export";
import { loadCheckinExportCsv } from "@/lib/checkin-export-data";
import { requireUser } from "@/lib/require-user";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Ajustes > "Exportar mis datos (CSV)": the basic check-in export, free for every signed-in user, with
 * the web cookie session. The Bearer route at /api/plus/export stays for the app's Plus screen.
 */
export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.unavailable ? "unavailable" : "unauthorized" }, { status: auth.unavailable ? 503 : 401 });
  }
  try {
    const csv = await loadCheckinExportCsv(auth.supabase, auth.userId);
    return new Response(csv, { status: 200, headers: CSV_HEADERS });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
