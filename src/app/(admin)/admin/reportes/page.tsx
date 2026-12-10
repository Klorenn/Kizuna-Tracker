import { ChatCircleText } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { AdminShell, Alert, Badge, Empty, FilterChips, When } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/require-admin";
import { feedbackStatusTone } from "@/lib/admin/view";
import {
  FEEDBACK_KIND_LABEL,
  FEEDBACK_STATUS_LABEL,
  parseReportFilters,
  type FeedbackKind,
  type FeedbackStatus,
  type ReportTab,
} from "@/lib/feedback/feedback";
import { createAdminClient } from "@/lib/supabase/admin";
import { reopenFeedback, resolveFeedback, setFeedbackStatus } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reportes", robots: { index: false, follow: false } };

const MAX_ROWS = 500;
const BTN =
  "inline-flex h-11 shrink-0 items-center rounded-md border border-outline-strong bg-surface px-4 text-body font-medium text-ink transition-colors duration-[120ms] hover:bg-field";

function href(tab: ReportTab, kind: FeedbackKind | null, status: FeedbackStatus | null) {
  const q = new URLSearchParams();
  if (tab === "solucionados") q.set("tab", tab);
  if (kind) q.set("kind", kind);
  if (status) q.set("status", status);
  const s = q.toString();
  return s ? `/admin/reportes?${s}` : "/admin/reportes";
}

export default async function ReportesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();

  const { kind, status, tab } = parseReportFilters(await searchParams);
  const admin = createAdminClient();

  const archive = tab === "solucionados";
  let query = admin
    .from("feedback")
    .select("id, user_id, kind, body, status, client, release, created_at, resolved_at, resolved_by")
    .order(archive ? "resolved_at" : "created_at", { ascending: false })
    .limit(MAX_ROWS);
  query = archive ? query.not("resolved_at", "is", null) : query.is("resolved_at", null);
  if (kind) query = query.eq("kind", kind);
  if (status) query = query.eq("status", status);
  const [{ data: rows, error }, pendingRes, solvedRes] = await Promise.all([
    query,
    admin.from("feedback").select("id", { count: "exact", head: true }).is("resolved_at", null),
    admin.from("feedback").select("id", { count: "exact", head: true }).not("resolved_at", "is", null),
  ]);
  const pendingCount = pendingRes.count ?? 0;
  const solvedCount = solvedRes.count ?? 0;

  // feedback.user_id points at auth.users, so look usernames up in profiles separately.
  const userIds = [
    ...new Set((rows ?? []).flatMap((r) => (r.resolved_by ? [r.user_id, r.resolved_by] : [r.user_id]))),
  ];
  const names = new Map<string, string>();
  if (userIds.length > 0) {
    const { data: profiles } = await admin.from("profiles").select("id, username").in("id", userIds);
    for (const p of profiles ?? []) if (p.username) names.set(p.id, p.username);
  }

  const kinds = Object.keys(FEEDBACK_KIND_LABEL) as FeedbackKind[];
  const statuses = Object.keys(FEEDBACK_STATUS_LABEL) as FeedbackStatus[];
  const now = Date.now();

  return (
    <AdminShell title="Reportes" description="Problemas e ideas que mandan los usuarios desde la app.">
      <div className="flex flex-col gap-2">
        <FilterChips
          label="Pendientes o solucionados"
          items={[
            { key: "pendientes", href: href("pendientes", kind, status), label: `Pendientes (${pendingCount})`, active: !archive },
            { key: "solucionados", href: href("solucionados", kind, status), label: `Solucionados (${solvedCount})`, active: archive },
          ]}
        />
        <FilterChips
          label="Filtrar por tipo"
          items={[
            { key: "all", href: href(tab, null, status), label: "Todos", active: !kind },
            ...kinds.map((k) => ({ key: k, href: href(tab, k, status), label: FEEDBACK_KIND_LABEL[k], active: kind === k })),
          ]}
        />
        <FilterChips
          label="Filtrar por estado"
          items={[
            { key: "all", href: href(tab, kind, null), label: "Cualquier estado", active: !status },
            ...statuses.map((s) => ({ key: s, href: href(tab, kind, s), label: FEEDBACK_STATUS_LABEL[s], active: status === s })),
          ]}
        />
      </div>

      {error ? <Alert tone="error">No se pudieron leer los reportes.</Alert> : null}
      {!error && (rows ?? []).length === 0 ? (
        <Empty
          icon={<ChatCircleText size={22} />}
          title={archive ? "Nada solucionado todavía." : "Sin reportes pendientes."}
          hint={
            kind || status
              ? "Prueba a quitar algún filtro."
              : archive
                ? "Los reportes que marques como solucionados se archivan aquí."
                : "Cuando alguien mande un problema o una idea, aparecerá aquí."
          }
        />
      ) : null}
      {(rows ?? []).length > 0 ? (
        <ul className="grid gap-3 lg:grid-cols-2">
          {(rows ?? []).map((r) => (
            <li key={r.id} className="flex flex-col rounded-lg border border-line bg-surface p-4 shadow-card">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-body font-semibold text-ink">{FEEDBACK_KIND_LABEL[r.kind as FeedbackKind] ?? r.kind}</span>
                <Badge tone={feedbackStatusTone(r.status)}>{FEEDBACK_STATUS_LABEL[r.status as FeedbackStatus] ?? r.status}</Badge>
                <When iso={r.created_at} now={now} className="ml-auto text-small text-muted" />
              </div>
              <p className="mt-1 text-small text-muted">
                <Link href={`/admin/usuarios/${r.user_id}`} className="font-medium text-accent underline-offset-2 hover:underline">
                  @{names.get(r.user_id) ?? "desconocido"}
                </Link>
                {", "}{r.client}{r.release ? `, build ${r.release}` : ""}
              </p>
              <p className="mt-3 flex-1 whitespace-pre-wrap break-words text-body text-ink">{r.body}</p>
              {archive ? (
                <div className="mt-4 flex items-center gap-2 border-t border-line pt-3">
                  <p className="min-w-0 flex-1 text-small text-muted">
                    Solucionado por @{(r.resolved_by && names.get(r.resolved_by)) || "desconocido"}
                    {r.resolved_at ? <> <When iso={r.resolved_at} now={now} /></> : null}
                  </p>
                  <form action={reopenFeedback}>
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" className={BTN}>Reabrir</button>
                  </form>
                </div>
              ) : (
                <div className="mt-4 flex flex-col gap-3 border-t border-line pt-3">
                  <form action={setFeedbackStatus} className="flex items-end gap-2">
                    <input type="hidden" name="id" value={r.id} />
                    <label className="flex min-w-0 flex-1 flex-col gap-1 text-small text-muted">
                      Estado
                      <select
                        name="status"
                        defaultValue={r.status}
                        className="h-11 rounded-md border border-outline-strong bg-surface px-3 text-body text-ink"
                      >
                        {statuses.map((s) => (
                          <option key={s} value={s}>{FEEDBACK_STATUS_LABEL[s]}</option>
                        ))}
                      </select>
                    </label>
                    <button type="submit" className={BTN}>Guardar</button>
                  </form>
                  <form action={resolveFeedback}>
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" className={`${BTN} w-full justify-center`}>Marcar como solucionado</button>
                  </form>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </AdminShell>
  );
}
