import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { formatUtc } from "@/lib/admin/format";
import { requireAdmin } from "@/lib/admin/require-admin";
import { ACTION_LABEL, barPercent, parseAdminStats, type AdminAction } from "@/lib/admin/stats";
import { ENTITLEMENT_STATUS_LABEL, type EntitlementStatus } from "@/lib/admin/subscriptions";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Resumen", robots: { index: false, follow: false } };

export default async function AdminPage() {
  await requireAdmin();

  const admin = createAdminClient();
  const [statsRes, actionsRes] = await Promise.all([
    admin.rpc("admin_stats"),
    admin
      .from("admin_actions")
      .select("id,admin_id,target_user_id,action,detail,created_at")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const stats = statsRes.error ? null : parseAdminStats(statsRes.data);
  const actions = actionsRes.error ? [] : (actionsRes.data ?? []);

  const targetIds = [...new Set(actions.map((a) => a.target_user_id).filter((id): id is string => !!id))];
  const names = new Map<string, string>();
  if (targetIds.length > 0) {
    const { data: profiles } = await admin.from("profiles").select("id, username").in("id", targetIds);
    for (const p of profiles ?? []) if (p.username) names.set(p.id, p.username);
  }

  const cards: { label: string; value: number; href?: string }[] = !stats ? [] : [
    { label: "Usuarios", value: stats.usersTotal },
    { label: "Nuevos 7 días", value: stats.usersNew7d },
    { label: "Nuevos 30 días", value: stats.usersNew30d },
    { label: "Activos 7 días", value: stats.active7d },
    { label: "Plus regalado", value: stats.plusGifted },
    { label: "Cuentas eliminadas", value: stats.usersDeleted },
    { label: "Reportes nuevos", value: stats.feedbackNew, href: "/admin/reportes?status=nuevo" },
    { label: "Errores 24 h", value: stats.errors24h, href: "/admin/errores" },
  ];
  const max = Math.max(0, ...(stats?.checkinsDaily ?? []).map((d) => d.count));

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-8">
      <AdminNav current="resumen" />
      <h1 className="text-title text-ink">Resumen</h1>
      {!stats ? <p className="mt-4 text-body text-ink">No se pudieron leer las métricas.</p> : null}

      {stats ? (
        <>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map((c) => {
          const inner = (
            <>
              <p className="text-caption text-ink">{c.label}</p>
              <p className="text-title text-ink">{c.value}</p>
            </>
          );
          return (
            <li key={c.label}>
              {c.href ? (
                <Link href={c.href} className="block rounded-xl border border-line p-3">{inner}</Link>
              ) : (
                <div className="rounded-xl border border-line p-3">{inner}</div>
              )}
            </li>
          );
        })}
      </ul>

      <h2 className="mt-8 text-body font-semibold text-ink">Check-ins por día</h2>
      <ul className="mt-3 flex flex-col gap-1">
        {stats.checkinsDaily.map((d) => (
          <li key={d.date} className="flex items-center gap-3 text-caption text-ink">
            <span className="w-24 shrink-0">{d.date}</span>
            <div className="h-3 flex-1 rounded bg-line/40">
              <div className="h-3 rounded bg-ink" style={{ width: `${barPercent(d.count, max)}%` }} />
            </div>
            <span className="w-8 shrink-0 text-right">{d.count}</span>
          </li>
        ))}
      </ul>

      <h2 className="mt-8 text-body font-semibold text-ink">Suscripciones Play</h2>
      {stats.subscriptions.length === 0 ? (
        <p className="mt-3 text-body text-ink">Sin suscripciones.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-1">
          {stats.subscriptions.map((s) => (
            <li key={`${s.plan}-${s.status}`} className="text-caption text-ink">
              {s.plan} · {ENTITLEMENT_STATUS_LABEL[s.status as EntitlementStatus] ?? s.status}: {s.count}
            </li>
          ))}
        </ul>
      )}
        </>
      ) : null}

      <h2 className="mt-8 text-body font-semibold text-ink">Acciones recientes</h2>
      {actionsRes.error ? <p className="mt-3 text-body text-ink">No se pudieron leer las acciones.</p> : null}
      {!actionsRes.error && actions.length === 0 ? <p className="mt-3 text-body text-ink">Sin acciones.</p> : null}
      <ul className="mt-3 flex flex-col gap-2">
        {actions.map((a) => (
          <li key={a.id} className="rounded-xl border border-line p-3 text-caption text-ink">
            <span>{formatUtc(a.created_at)}</span>
            {" · "}
            <span className="font-semibold">{ACTION_LABEL[a.action as AdminAction] ?? a.action}</span>
            {a.target_user_id ? (
              <>
                {" · "}
                <Link href={`/admin/usuarios/${a.target_user_id}`} className="underline">
                  @{names.get(a.target_user_id) ?? "desconocido"}
                </Link>
              </>
            ) : null}
            {a.detail ? <span>{" · "}{typeof a.detail === "string" ? a.detail : JSON.stringify(a.detail)}</span> : null}
          </li>
        ))}
      </ul>
    </main>
  );
}
