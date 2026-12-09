import Link from "next/link";
import { notFound } from "next/navigation";
import { isAdminUser } from "@/lib/client-errors/admin";
import {
  FEEDBACK_KIND_LABEL,
  FEEDBACK_STATUS_LABEL,
  parseReportFilters,
  type FeedbackKind,
  type FeedbackStatus,
} from "@/lib/feedback/feedback";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerClient } from "@/lib/supabase/server";
import { setFeedbackStatus } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reportes", robots: { index: false, follow: false } };

const MAX_ROWS = 500;

function href(kind: FeedbackKind | null, status: FeedbackStatus | null) {
  const q = new URLSearchParams();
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
  const supabase = await createServerClient();
  const { data } = await supabase.auth.getUser();
  if (!isAdminUser(data?.user?.id, process.env.ADMIN_USER_IDS)) notFound();

  const { kind, status } = parseReportFilters(await searchParams);
  const admin = createAdminClient();

  let query = admin
    .from("feedback")
    .select("id, user_id, kind, body, status, client, release, created_at")
    .order("created_at", { ascending: false })
    .limit(MAX_ROWS);
  if (kind) query = query.eq("kind", kind);
  if (status) query = query.eq("status", status);
  const { data: rows, error } = await query;

  // feedback.user_id points at auth.users, so look usernames up in profiles separately.
  const userIds = [...new Set((rows ?? []).map((r) => r.user_id))];
  const names = new Map<string, string>();
  if (userIds.length > 0) {
    const { data: profiles } = await admin.from("profiles").select("id, username").in("id", userIds);
    for (const p of profiles ?? []) if (p.username) names.set(p.id, p.username);
  }

  const kinds = Object.keys(FEEDBACK_KIND_LABEL) as FeedbackKind[];
  const statuses = Object.keys(FEEDBACK_STATUS_LABEL) as FeedbackStatus[];
  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1 text-caption ${active ? "border-ink text-ink font-semibold" : "border-line text-ink"}`;

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-8">
      <h1 className="text-title text-ink">Reportes</h1>
      <nav className="mt-4 flex flex-wrap gap-2" aria-label="Filtros">
        <Link href={href(null, status)} className={chip(!kind)}>Todos</Link>
        {kinds.map((k) => (
          <Link key={k} href={href(k, status)} className={chip(kind === k)}>{FEEDBACK_KIND_LABEL[k]}</Link>
        ))}
        <span className="w-px bg-line" aria-hidden="true" />
        <Link href={href(kind, null)} className={chip(!status)}>Cualquier estado</Link>
        {statuses.map((s) => (
          <Link key={s} href={href(kind, s)} className={chip(status === s)}>{FEEDBACK_STATUS_LABEL[s]}</Link>
        ))}
      </nav>
      {error ? <p className="mt-4 text-body text-ink">No se pudieron leer los reportes.</p> : null}
      {!error && (rows ?? []).length === 0 ? <p className="mt-4 text-body text-ink">Sin reportes.</p> : null}
      <ul className="mt-4 flex flex-col gap-3">
        {(rows ?? []).map((r) => (
          <li key={r.id} className="rounded-xl border border-line p-3">
            <p className="text-caption text-ink">
              <span className="font-semibold">{FEEDBACK_KIND_LABEL[r.kind as FeedbackKind] ?? r.kind}</span>
              {" · "}@{names.get(r.user_id) ?? "desconocido"}
              {" · "}{new Date(r.created_at).toISOString().replace("T", " ").slice(0, 16)} UTC
              {" · "}{r.client}{r.release ? ` · build ${r.release}` : ""}
            </p>
            <p className="mt-2 whitespace-pre-wrap break-words text-body text-ink">{r.body}</p>
            <form action={setFeedbackStatus} className="mt-3 flex items-center gap-2">
              <input type="hidden" name="id" value={r.id} />
              <select name="status" defaultValue={r.status} className="rounded-lg border border-line bg-transparent px-2 py-1 text-caption text-ink">
                {statuses.map((s) => (
                  <option key={s} value={s}>{FEEDBACK_STATUS_LABEL[s]}</option>
                ))}
              </select>
              <button type="submit" className="rounded-lg border border-line px-3 py-1 text-caption text-ink">Guardar</button>
            </form>
          </li>
        ))}
      </ul>
    </main>
  );
}
