import { CaretDown, SealCheck } from "@phosphor-icons/react/dist/ssr";
import { AdminShell, Alert, Badge, Empty, When } from "@/components/admin/ui";
import { formatUtc } from "@/lib/admin/format";
import { requireAdmin } from "@/lib/admin/require-admin";
import { groupErrors, type ErrorRowView } from "@/lib/client-errors/admin";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Errores", robots: { index: false, follow: false } };

const DAYS = 7;
const MAX_ROWS = 2000;

/** Owner-only: ADMIN_USER_IDS (server env, set in Vercel). Anyone else, signed in or not, gets the 404. */
export default async function ErroresPage() {
  await requireAdmin();

  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
  const { data: rows, error } = await createAdminClient()
    .from("client_errors")
    .select("fingerprint, kind, message, stack, url_path, ua_kind, release, count, last_seen_at")
    .gte("last_seen_at", since)
    .order("last_seen_at", { ascending: false })
    .limit(MAX_ROWS);
  const groups = groupErrors((rows ?? []) as ErrorRowView[]);
  const now = Date.now();

  return (
    <AdminShell current="errores" title="Errores" description={`Errores de la app agrupados, últimos ${DAYS} días. Toca uno para ver el detalle.`}>
      {error ? <Alert tone="error">No se pudieron leer los errores.</Alert> : null}
      {!error && groups.length === 0 ? (
        <Empty icon={<SealCheck size={22} />} title="Sin errores." hint={`Nada registrado en los últimos ${DAYS} días.`} />
      ) : null}
      {groups.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {groups.map((g) => (
            <li key={g.fingerprint} className="rounded-lg border border-line bg-surface shadow-card">
              <details className="group">
                <summary className="flex cursor-pointer list-none items-start gap-3 rounded-lg p-4 [&::-webkit-details-marker]:hidden">
                  <span className="flex h-7 min-w-12 shrink-0 items-center justify-center rounded-full bg-alert-soft px-2 font-mono text-[13px] font-semibold text-alert-text">
                    {g.count}×
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-body font-medium text-ink">{g.message.slice(0, 160)}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-muted">
                      <Badge tone="neutral">{g.kind === "server" ? "server" : g.kind}</Badge>
                      <When iso={g.lastSeen} now={now} />
                      <span className="min-w-0 break-all">{g.path}</span>
                    </span>
                  </span>
                  <CaretDown size={18} aria-hidden className="mt-1 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
                </summary>
                <div className="border-t border-line px-4 pb-4 pt-3">
                  <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-small">
                    <dt className="text-muted">Tipo</dt><dd className="text-ink">{g.kind === "server" ? "server (reportado por el cliente, no verificado)" : g.kind}</dd>
                    <dt className="text-muted">Última vez</dt><dd className="text-ink">{formatUtc(g.lastSeen)}</dd>
                    <dt className="text-muted">Ruta</dt><dd className="break-all text-ink">{g.path}</dd>
                    <dt className="text-muted">Cliente</dt><dd className="text-ink">{g.uaKind}</dd>
                    <dt className="text-muted">Release</dt><dd className="text-ink">{g.release ?? "-"}</dd>
                    <dt className="text-muted">Huella</dt><dd className="break-all font-mono text-ink">{g.fingerprint}</dd>
                  </dl>
                  <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md bg-field p-3 font-mono text-[12px] leading-relaxed text-ink">{g.stack ?? "(sin stack)"}</pre>
                </div>
              </details>
            </li>
          ))}
        </ul>
      ) : null}
    </AdminShell>
  );
}
