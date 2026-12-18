import { Bug, ChatCircleText, ClockCounterClockwise, Gift, MagnifyingGlass, Pulse, Tray, UserMinus, UserPlus, UsersThree } from "@phosphor-icons/react/dist/ssr";
import { ActionTimeline, CheckinChart, StatTile } from "@/components/admin/summary";
import { AdminShell, Alert, Badge, Empty, Panel } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/require-admin";
import { parseAdminStats } from "@/lib/admin/stats";
import { ENTITLEMENT_STATUS_LABEL, type EntitlementStatus } from "@/lib/admin/subscriptions";
import { entitlementTone, formatDay, greetingFor, longDay, percentOf, planLabel } from "@/lib/admin/view";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Resumen", robots: { index: false, follow: false } };

export default async function AdminPage() {
  const { userId } = await requireAdmin();

  const admin = createAdminClient();
  const [statsRes, actionsRes, meRes] = await Promise.all([
    admin.rpc("admin_stats"),
    admin
      .from("admin_actions")
      .select("id,admin_id,target_user_id,action,detail,created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    admin.from("profiles").select("username, first_name, last_name").eq("id", userId).maybeSingle(),
  ]);

  const stats = statsRes.error ? null : parseAdminStats(statsRes.data);
  const actions = actionsRes.error ? [] : (actionsRes.data ?? []);

  const targetIds = [...new Set(actions.map((a) => a.target_user_id).filter((id): id is string => !!id))];
  const names = new Map<string, string>();
  if (targetIds.length > 0) {
    const { data: profiles } = await admin.from("profiles").select("id, username").in("id", targetIds);
    for (const p of profiles ?? []) if (p.username) names.set(p.id, p.username);
  }

  const now = Date.now();
  const me = meRes.error ? null : meRes.data;
  const icon = { size: 18, weight: "fill" as const };
  const days = stats?.checkinsDaily ?? [];
  const checkinTotal = days.reduce((s, d) => s + d.count, 0);

  return (
    <AdminShell
      title={greetingFor(me ? `${me.first_name} ${me.last_name}` : null, me?.username)}
      description={longDay(now)}
    >
      <form method="get" action="/admin/usuarios" role="search" className="flex gap-2">
        <div className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-md border border-outline-strong bg-surface px-3 transition-[border-color,box-shadow] duration-[120ms] focus-within:border-accent focus-within:shadow-[inset_0_0_0_1px_var(--color-accent)]">
          <MagnifyingGlass size={20} aria-hidden className="shrink-0 text-muted" />
          <input
            type="search"
            name="q"
            required
            minLength={2}
            maxLength={100}
            placeholder="Usuario, nombre o email"
            aria-label="Buscar usuario"
            className="h-full min-w-0 flex-1 bg-transparent text-body text-ink caret-accent outline-none placeholder:text-muted"
          />
        </div>
        <button
          type="submit"
          className="inline-flex h-12 shrink-0 items-center rounded-md bg-accent px-5 text-body font-medium text-on-accent transition-colors duration-[120ms] hover:bg-accent-hover"
        >
          Buscar
        </button>
      </form>

      {!stats ? <Alert tone="error">No se pudieron leer las métricas.</Alert> : null}

      {stats ? (
        <>
          {/* Review queue first (reportes / errores), then pulse metrics. */}
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Métricas">
            <li className="col-span-2 lg:col-span-1">
              <StatTile
                icon={<ChatCircleText {...icon} />}
                label="Reportes nuevos"
                value={stats.feedbackNew}
                hint={stats.feedbackNew > 0 ? "Por revisar" : "Todo revisado"}
                href="/admin/reportes"
                attention={stats.feedbackNew > 0}
                wide
              />
            </li>
            <li className="col-span-2 lg:col-span-1">
              <StatTile
                icon={<Bug {...icon} />}
                label="Errores 24 h"
                value={stats.errors24h}
                hint={stats.errors24h > 0 ? "Revisar errores" : "Sin errores"}
                href="/admin/errores"
                attention={stats.errors24h > 0}
                wide
              />
            </li>
            <li>
              <StatTile icon={<Pulse {...icon} />} label="Activos 7 días" value={stats.active7d} hint={`${percentOf(stats.active7d, stats.usersTotal)}% de los usuarios`} />
            </li>
            <li>
              <StatTile icon={<UsersThree {...icon} />} label="Usuarios" value={stats.usersTotal} hint={`+${stats.usersNew7d} esta semana`} />
            </li>
            <li>
              <StatTile icon={<UserPlus {...icon} />} label="Nuevos 7 días" value={stats.usersNew7d} hint={`${stats.usersNew30d} en 30 días`} />
            </li>
            <li>
              <StatTile icon={<UserPlus {...icon} />} label="Nuevos 30 días" value={stats.usersNew30d} hint={`${percentOf(stats.usersNew30d, stats.usersTotal)}% del total`} />
            </li>
            <li>
              <StatTile icon={<Gift {...icon} />} label="Plus regalado" value={stats.plusGifted} hint="Ver suscripciones" href="/admin/suscripciones" />
            </li>
            <li>
              <StatTile icon={<UserMinus {...icon} />} label="Cuentas eliminadas" value={stats.usersDeleted} />
            </li>
          </ul>

          <Panel
            title="Check-ins por día"
            id="checkins"
            description={
              days.length > 0
                ? `${checkinTotal.toLocaleString("es")} en ${days.length} días, del ${formatDay(days[0].date)} al ${formatDay(days[days.length - 1].date)}`
                : undefined
            }
          >
            <CheckinChart days={days} />
          </Panel>
        </>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        {stats ? (
          <Panel title="Suscripciones Play" id="play" description="Cuentas por plan y estado.">
            {stats.subscriptions.length === 0 ? (
              <Empty icon={<Tray size={22} />} title="Sin suscripciones." hint="Aparecerán aquí cuando alguien pague Plus en Google Play." />
            ) : (
              <ul className="flex flex-col">
                {stats.subscriptions.map((s) => (
                  <li key={`${s.plan}-${s.status}`} className="flex items-center gap-3 border-b border-line py-2.5 first:pt-0 last:border-b-0 last:pb-0">
                    <span className="min-w-0 flex-1 truncate text-body text-ink">{planLabel(s.plan)}</span>
                    <Badge tone={entitlementTone(s.status)}>{ENTITLEMENT_STATUS_LABEL[s.status as EntitlementStatus] ?? s.status}</Badge>
                    <span className="w-10 shrink-0 text-right font-mono text-[15px] font-semibold text-ink">{s.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        ) : null}

        <Panel title="Acciones recientes" id="acciones" description="Lo último que hizo un admin.">
          {actionsRes.error ? <Alert tone="error">No se pudieron leer las acciones.</Alert> : null}
          {!actionsRes.error && actions.length === 0 ? (
            <Empty icon={<ClockCounterClockwise size={22} />} title="Sin acciones." hint="Los regalos y suspensiones quedarán registrados aquí." />
          ) : null}
          {actions.length > 0 ? (
            <ActionTimeline
              now={now}
              items={actions.map((a) => ({
                id: a.id,
                action: a.action,
                created_at: a.created_at,
                detail: a.detail,
                target: a.target_user_id ? { id: a.target_user_id, username: names.get(a.target_user_id) ?? null } : null,
              }))}
            />
          ) : null}
        </Panel>
      </div>
    </AdminShell>
  );
}
