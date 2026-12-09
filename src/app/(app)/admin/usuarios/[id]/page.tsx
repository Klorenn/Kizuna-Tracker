import { notFound } from "next/navigation";
import { revokePlusGrant, grantPlus, suspendUser, unsuspendUser } from "@/app/(app)/admin/usuarios/actions";
import { AdminNav } from "@/components/admin/AdminNav";
import { adminMessage, canSuspend } from "@/lib/admin/actions";
import { formatUtc } from "@/lib/admin/format";
import { requireAdmin } from "@/lib/admin/require-admin";
import { ACTION_LABEL, type AdminAction } from "@/lib/admin/stats";
import { ACCOUNT_STATE_LABEL, accountState, detailOutcome, isUuid } from "@/lib/admin/users";
import { FEEDBACK_KIND_LABEL, FEEDBACK_STATUS_LABEL, type FeedbackKind, type FeedbackStatus } from "@/lib/feedback/feedback";
import { plusAccess } from "@/lib/subscription-access";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Usuario", robots: { index: false, follow: false } };

export default async function UsuarioPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { userId: actorId } = await requireAdmin();

  const { id } = await params;
  const sp = await searchParams;
  if (!isUuid(id)) notFound();

  const admin = createAdminClient();
  const [auth, profile, habits, checkins, lastCheckin, entitlement, grants, feedback, actions] = await Promise.all([
    admin.auth.admin.getUserById(id),
    admin.from("profiles").select("username, first_name, last_name, deleted_at").eq("id", id).maybeSingle(),
    admin.from("habits").select("id", { count: "exact", head: true }).eq("user_id", id),
    admin.from("checkins").select("id", { count: "exact", head: true }).eq("user_id", id).is("rejected_at", null),
    admin.from("checkins").select("local_date").eq("user_id", id).is("rejected_at", null).order("local_date", { ascending: false }).limit(1),
    admin.from("subscription_entitlements").select("plan, status, expires_at").eq("user_id", id).maybeSingle(),
    admin.from("plus_grants").select("id, expires_at, reason, created_at, revoked_at").eq("user_id", id).order("created_at", { ascending: false }),
    admin.from("feedback").select("id, kind, body, status, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(20),
    admin.from("admin_actions").select("id, action, detail, created_at").eq("target_user_id", id).order("created_at", { ascending: false }).limit(50),
  ]);

  const user = auth.data?.user ?? null;
  const prof = profile.data ?? null;
  // A missing auth user is a 404 from Supabase (not a failure); any other failed read is shown as an error.
  const outcome = detailOutcome({ authError: auth.error, authUser: user, profileError: profile.error, profile: prof });
  if (outcome === "not_found") notFound();
  const lookupFailed = outcome === "failed";

  const state = accountState({ bannedUntil: user?.banned_until ?? null, deletedAt: prof?.deleted_at ?? null });
  const access = plusAccess({ entitlement: entitlement.data, grants: grants.data });
  const now = Date.now();
  const grantRows = grants.data ?? [];
  const activeGrants = grantRows.filter((g) => !g.revoked_at && Date.parse(g.expires_at) > now);
  const pastGrants = grantRows.filter((g) => !activeGrants.includes(g));
  const fullName = prof ? `${prof.first_name} ${prof.last_name}`.trim() : "";
  const okMsg = adminMessage(sp.ok);
  const errMsg = okMsg ? null : adminMessage(sp.error);
  const canSuspendTarget = canSuspend(actorId, id, process.env.ADMIN_USER_IDS) === null;
  const err = (msg: string) => <p className="text-body text-ink">{msg}</p>;

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-8">
      <AdminNav current="usuarios" />
      <h1 className="text-title text-ink">@{prof?.username ?? "sin usuario"}</h1>
      {okMsg ? <p role="status" className="mt-3 rounded-xl border border-line p-3 text-body text-ink">{okMsg}</p> : null}
      {errMsg ? <p role="alert" className="mt-3 rounded-xl border border-line p-3 text-body font-semibold text-ink">{errMsg}</p> : null}

      <section className="mt-6" aria-labelledby="cuenta">
        <h2 id="cuenta" className="text-body font-semibold text-ink">Cuenta</h2>
        {lookupFailed ? err("No se pudo leer la cuenta.") : (
        <dl className="mt-2 text-body text-ink">
          <div>Nombre: {fullName || "—"}</div>
          <div>Email: {user?.email ?? "—"}</div>
          <div>Alta: {formatUtc(user?.created_at)}</div>
          <div>Último acceso: {formatUtc(user?.last_sign_in_at)}</div>
          <div>Estado: {ACCOUNT_STATE_LABEL[state]}{state === "suspendida" ? ` hasta ${formatUtc(user?.banned_until)}` : ""}</div>
        </dl>
        )}
      </section>

      <section className="mt-6" aria-labelledby="actividad">
        <h2 id="actividad" className="text-body font-semibold text-ink">Actividad</h2>
        {habits.error || checkins.error || lastCheckin.error ? (
          err("No se pudo leer la actividad.")
        ) : (
          <dl className="mt-2 text-body text-ink">
            <div>Hábitos: {habits.count ?? 0}</div>
            <div>Check-ins: {checkins.count ?? 0}</div>
            <div>Último check-in: {lastCheckin.data?.[0]?.local_date ?? "—"}</div>
          </dl>
        )}
      </section>

      <section className="mt-6" aria-labelledby="suscripcion">
        <h2 id="suscripcion" className="text-body font-semibold text-ink">Suscripción</h2>
        {entitlement.error || grants.error ? (
          err("No se pudo leer la suscripción.")
        ) : (
          <dl className="mt-2 text-body text-ink">
            <div>
              Google Play:{" "}
              {entitlement.data
                ? `${entitlement.data.plan} · ${entitlement.data.status} · vence ${formatUtc(entitlement.data.expires_at)}`
                : "Sin suscripción"}
            </div>
            <div>
              Acceso Plus: {access.hasPlus ? "Sí" : "No"}
              {access.giftedUntil ? ` · Plus hasta ${formatUtc(access.giftedUntil)}` : ""}
            </div>
          </dl>
        )}
      </section>

      <section className="mt-6" aria-labelledby="regalos">
        <h2 id="regalos" className="text-body font-semibold text-ink">Regalos</h2>
        {grants.error ? (
          err("No se pudieron leer los regalos.")
        ) : grantRows.length === 0 ? (
          <p className="mt-2 text-body text-ink">Sin regalos.</p>
        ) : (
          <>
            <ul className="mt-2 flex flex-col gap-2">
              {activeGrants.map((g) => (
                <li key={g.id} className="rounded-xl border border-line p-3 text-caption text-ink">
                  Activo · hasta {formatUtc(g.expires_at)} · {g.reason}
                  <form action={revokePlusGrant} className="mt-2 flex items-center gap-2">
                    <input type="hidden" name="userId" value={id} />
                    <input type="hidden" name="grantId" value={g.id} />
                    <label className="flex items-center gap-1">
                      <input type="checkbox" required /> Confirmo
                    </label>
                    <button type="submit" className="rounded-lg border border-line px-3 py-1">Revocar</button>
                  </form>
                </li>
              ))}
            </ul>
            {pastGrants.length > 0 ? (
              <ul className="mt-2 flex flex-col gap-2">
                {pastGrants.map((g) => (
                  <li key={g.id} className="rounded-xl border border-line p-3 text-caption text-ink">
                    {g.revoked_at ? `Revocado ${formatUtc(g.revoked_at)}` : `Vencido ${formatUtc(g.expires_at)}`} · {g.reason}
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        )}
      </section>

      <section className="mt-6" aria-label="Acciones" data-slot="admin-actions">
        <h2 className="text-body font-semibold text-ink">Acciones</h2>
        {!lookupFailed && state !== "eliminada" ? (
          <form action={grantPlus} className="mt-2 flex flex-wrap items-end gap-2 text-caption text-ink">
            <input type="hidden" name="userId" value={id} />
            <label className="flex flex-col gap-1">
              Meses
              <input type="number" name="months" min={1} max={36} step={1} defaultValue={1} required className="w-20 rounded-lg border border-line px-2 py-1" />
            </label>
            <label className="flex flex-col gap-1">
              Motivo
              <input type="text" name="reason" maxLength={120} required className="rounded-lg border border-line px-2 py-1" />
            </label>
            <button type="submit" className="rounded-lg border border-line px-3 py-1">Regalar Plus</button>
          </form>
        ) : null}
        {!lookupFailed && state === "activa" && canSuspendTarget ? (
          <form action={suspendUser} className="mt-3 flex flex-wrap items-end gap-2 text-caption text-ink">
            <input type="hidden" name="userId" value={id} />
            <label className="flex flex-col gap-1">
              Motivo
              <input type="text" name="reason" maxLength={200} required className="rounded-lg border border-line px-2 py-1" />
            </label>
            <label className="flex items-center gap-1">
              <input type="checkbox" required /> Confirmo
            </label>
            <button type="submit" className="rounded-lg border border-line px-3 py-1">Suspender</button>
          </form>
        ) : null}
        {!lookupFailed && state === "suspendida" ? (
          <form action={unsuspendUser} className="mt-3">
            <input type="hidden" name="userId" value={id} />
            <button type="submit" className="rounded-lg border border-line px-3 py-1 text-caption text-ink">Reactivar</button>
          </form>
        ) : null}
      </section>

      <section className="mt-6" aria-labelledby="reportes">
        <h2 id="reportes" className="text-body font-semibold text-ink">Reportes</h2>
        {feedback.error ? (
          err("No se pudieron leer los reportes.")
        ) : (feedback.data ?? []).length === 0 ? (
          <p className="mt-2 text-body text-ink">Sin reportes.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {(feedback.data ?? []).map((f) => (
              <li key={f.id} className="rounded-xl border border-line p-3">
                <p className="text-caption text-ink">
                  {FEEDBACK_KIND_LABEL[f.kind as FeedbackKind] ?? f.kind} · {FEEDBACK_STATUS_LABEL[f.status as FeedbackStatus] ?? f.status} · {formatUtc(f.created_at)}
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words text-body text-ink">{f.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6" aria-labelledby="historial">
        <h2 id="historial" className="text-body font-semibold text-ink">Historial de acciones</h2>
        {actions.error ? (
          err("No se pudo leer el historial.")
        ) : (actions.data ?? []).length === 0 ? (
          <p className="mt-2 text-body text-ink">Sin acciones.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {(actions.data ?? []).map((a) => (
              <li key={a.id} className="text-caption text-ink">
                {formatUtc(a.created_at)} · {ACTION_LABEL[a.action as AdminAction] ?? a.action}
                {a.detail ? ` · ${a.detail}` : ""}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
