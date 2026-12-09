import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { formatUtc } from "@/lib/admin/format";
import { requireAdmin } from "@/lib/admin/require-admin";
import {
  ENTITLEMENT_STATUSES,
  ENTITLEMENT_STATUS_LABEL,
  LIST_CAP,
  hitCap,
  parseStatusFilter,
  withUsernames,
} from "@/lib/admin/subscriptions";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Suscripciones", robots: { index: false, follow: false } };

export default async function SuscripcionesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();

  const status = parseStatusFilter(await searchParams);
  const admin = createAdminClient();

  let entQuery = admin
    .from("subscription_entitlements")
    .select("user_id, plan, status, expires_at, updated_at")
    .order("expires_at", { ascending: false })
    .limit(LIST_CAP);
  if (status) entQuery = entQuery.eq("status", status);

  const [ents, grants] = await Promise.all([
    entQuery,
    admin
      .from("plus_grants")
      .select("id, user_id, expires_at, reason")
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("expires_at", { ascending: false })
      .limit(LIST_CAP),
  ]);

  const entRows = ents.data ?? [];
  const grantRows = grants.data ?? [];
  const userIds = [...new Set([...entRows, ...grantRows].map((r) => r.user_id))];
  let profiles: { id: string; username: string }[] = [];
  let profilesFailed = false;
  if (userIds.length > 0) {
    const res = await admin.from("profiles").select("id, username").in("id", userIds);
    if (res.error) profilesFailed = true;
    profiles = (res.data ?? []).filter((p): p is { id: string; username: string } => !!p.username);
  }
  const entitlements = withUsernames(entRows, profiles);
  const giftRows = withUsernames(grantRows, profiles);

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1 text-caption ${active ? "border-ink text-ink font-semibold" : "border-line text-ink"}`;
  const who = (r: { user_id: string; username: string | null }) => (
    <Link href={`/admin/usuarios/${r.user_id}`} className="font-semibold underline">
      {r.username ? `@${r.username}` : "desconocido"}
    </Link>
  );

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-8">
      <AdminNav current="suscripciones" />
      <h1 className="text-title text-ink">Suscripciones</h1>
      <nav className="mt-4 flex flex-wrap gap-2" aria-label="Filtros">
        <Link href="/admin/suscripciones" className={chip(!status)}>Todas</Link>
        {ENTITLEMENT_STATUSES.map((s) => (
          <Link key={s} href={`/admin/suscripciones?status=${s}`} className={chip(status === s)}>
            {ENTITLEMENT_STATUS_LABEL[s]}
          </Link>
        ))}
      </nav>
      {profilesFailed ? <p className="mt-4 text-body text-ink">No se pudieron leer los nombres de usuario.</p> : null}

      <h2 className="mt-6 text-body font-semibold text-ink">Suscripciones</h2>
      {ents.error ? <p className="mt-2 text-body text-ink">No se pudieron leer las suscripciones.</p> : null}
      {!ents.error && entitlements.length === 0 ? <p className="mt-2 text-body text-ink">Sin suscripciones.</p> : null}
      <ul className="mt-2 flex flex-col gap-2">
        {entitlements.map((r) => (
          <li key={r.user_id} className="rounded-xl border border-line p-3 text-caption text-ink">
            {who(r)}
            {" · "}{r.plan}
            {" · "}{ENTITLEMENT_STATUS_LABEL[r.status as keyof typeof ENTITLEMENT_STATUS_LABEL] ?? r.status}
            {" · vence "}{formatUtc(r.expires_at)}
          </li>
        ))}
      </ul>
      {hitCap(entRows) ? <p className="mt-2 text-caption text-ink">Mostrando las primeras {LIST_CAP}.</p> : null}

      <h2 className="mt-6 text-body font-semibold text-ink">Regalos activos</h2>
      {grants.error ? <p className="mt-2 text-body text-ink">No se pudieron leer los regalos.</p> : null}
      {!grants.error && giftRows.length === 0 ? <p className="mt-2 text-body text-ink">Sin regalos activos.</p> : null}
      <ul className="mt-2 flex flex-col gap-2">
        {giftRows.map((r) => (
          <li key={r.id} className="rounded-xl border border-line p-3 text-caption text-ink">
            {who(r)}
            {" · vence "}{formatUtc(r.expires_at)}
            {r.reason ? ` · ${r.reason}` : ""}
          </li>
        ))}
      </ul>
      {hitCap(grantRows) ? <p className="mt-2 text-caption text-ink">Mostrando las primeras {LIST_CAP}.</p> : null}
    </main>
  );
}
