import { Gift, Tray } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { AdminShell, Alert, Badge, CapNote, Empty, FilterChips, Panel, UserAvatar } from "@/components/admin/ui";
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
import { entitlementTone, avatarMap, type AdminAvatar, formatDay, planLabel } from "@/lib/admin/view";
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
      // expires_at null = a gift with no end date; it is always current until revoked.
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
      .order("expires_at", { ascending: false, nullsFirst: true })
      .limit(LIST_CAP),
  ]);

  const entRows = ents.data ?? [];
  const grantRows = grants.data ?? [];
  const userIds = [...new Set([...entRows, ...grantRows].map((r) => r.user_id))];
  let profiles: { id: string; username: string }[] = [];
  let avatars = new Map<string, AdminAvatar>();
  let profilesFailed = false;
  if (userIds.length > 0) {
    const res = await admin.from("profiles").select("id, username, avatar_path, avatar_updated_at, avatar_preset").in("id", userIds);
    if (res.error) profilesFailed = true;
    avatars = res.error ? avatars : avatarMap(res.data);
    profiles = (res.data ?? []).flatMap((p) => (p.username ? [{ id: p.id, username: p.username }] : []));
  }
  const entitlements = withUsernames(entRows, profiles);
  const giftRows = withUsernames(grantRows, profiles);

  const row = "flex items-center gap-3 rounded-md border border-line bg-surface p-3 transition-colors duration-[120ms] hover:border-outline-strong";
  const who = (username: string | null) => (
    <span className="truncate text-body font-semibold text-ink">{username ? `@${username}` : "desconocido"}</span>
  );

  return (
    <AdminShell title="Suscripciones" description="Suscripciones de Google Play y regalos de Plus vigentes.">
      <FilterChips
        label="Filtros"
        items={[
          { key: "all", href: "/admin/suscripciones", label: "Todas", active: !status },
          ...ENTITLEMENT_STATUSES.map((s) => ({
            key: s,
            href: `/admin/suscripciones?status=${s}`,
            label: ENTITLEMENT_STATUS_LABEL[s],
            active: status === s,
          })),
        ]}
      />
      {profilesFailed ? <Alert tone="error">No se pudieron leer los nombres de usuario.</Alert> : null}

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Panel title="Suscripciones" id="subs" description={status ? `Filtrando: ${ENTITLEMENT_STATUS_LABEL[status]}` : "Todas las de Google Play."}>
          {ents.error ? <Alert tone="error">No se pudieron leer las suscripciones.</Alert> : null}
          {!ents.error && entitlements.length === 0 ? (
            <Empty icon={<Tray size={22} />} title="Sin suscripciones." hint={status ? "Prueba con otro estado." : undefined} />
          ) : null}
          {entitlements.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {entitlements.map((r) => (
                <li key={r.user_id}>
                  <Link href={`/admin/usuarios/${r.user_id}`} className={row}>
                    <UserAvatar name={r.username ?? "?"} src={avatars.get(r.user_id)?.src} preset={avatars.get(r.user_id)?.preset} />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        {who(r.username)}
                        <Badge tone={entitlementTone(r.status)}>
                          {ENTITLEMENT_STATUS_LABEL[r.status as keyof typeof ENTITLEMENT_STATUS_LABEL] ?? r.status}
                        </Badge>
                      </div>
                      <p className="truncate text-small text-muted">
                        {planLabel(r.plan)}, vence <span title={formatUtc(r.expires_at)}>{formatDay(r.expires_at)}</span>
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          {hitCap(entRows) ? <div className="mt-3"><CapNote>Mostrando las primeras {LIST_CAP}.</CapNote></div> : null}
        </Panel>

        <Panel title="Regalos activos" id="gifts" description="Plus regalado que sigue vigente.">
          {grants.error ? <Alert tone="error">No se pudieron leer los regalos.</Alert> : null}
          {!grants.error && giftRows.length === 0 ? <Empty icon={<Gift size={22} />} title="Sin regalos activos." /> : null}
          {giftRows.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {giftRows.map((r) => (
                <li key={r.id}>
                  <Link href={`/admin/usuarios/${r.user_id}`} className={row}>
                    <UserAvatar name={r.username ?? "?"} src={avatars.get(r.user_id)?.src} preset={avatars.get(r.user_id)?.preset} />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        {who(r.username)}
                        <span className="ml-auto shrink-0 text-small text-muted">
                          {r.expires_at === null ? (
                            "Sin vencimiento"
                          ) : (
                            <>
                              vence <span title={formatUtc(r.expires_at)}>{formatDay(r.expires_at)}</span>
                            </>
                          )}
                        </span>
                      </div>
                      {r.reason ? <p className="truncate text-small text-muted">{r.reason}</p> : null}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          {hitCap(grantRows) ? <div className="mt-3"><CapNote>Mostrando las primeras {LIST_CAP}.</CapNote></div> : null}
        </Panel>
      </div>
    </AdminShell>
  );
}
