import { NextResponse } from "next/server";
import { requireUser } from "@/lib/mobile-auth";
import { fetchAll } from "@/lib/paginate";
import { checkinExportCsv } from "@/lib/checkin-export";
import { hasPlusAccess } from "@/lib/subscription-access";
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

  const { data: entitlement, error: entitlementError } = await db
    .from("subscription_entitlements")
    .select("status,expires_at")
    .maybeSingle();
  if (entitlementError) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  if (!hasPlusAccess(entitlement)) return NextResponse.json({ error: "plus_required" }, { status: 403 });

  try {
    const [habits, checkins] = await Promise.all([
      fetchAll<{ id: string; name: string }>((from, to) =>
        db.from("habits").select("id,name").eq("user_id", auth.userId).order("id").range(from, to),
      ),
      fetchAll<{ id: string; habit_id: string; local_date: string; created_at: string }>((from, to) =>
        db.from("checkins").select("id,habit_id,local_date,created_at").eq("user_id", auth.userId).is("rejected_at", null).order("local_date").order("id").range(from, to),
      ),
    ]);
    const names = new Map(habits.map((habit) => [habit.id, habit.name]));
    const csv = checkinExportCsv(checkins.map((item) => ({
      date: item.local_date,
      habit: names.get(item.habit_id) ?? "Hábito eliminado",
      recordedAt: item.created_at,
    })));
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="kizuna-registros.csv"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
