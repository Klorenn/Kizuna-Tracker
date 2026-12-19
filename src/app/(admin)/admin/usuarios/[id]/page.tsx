import { ChatCircleText, ClockCounterClockwise, Eye, EyeSlash, Gift, ListChecks, Prohibit } from "@phosphor-icons/react/dist/ssr";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { adminDeleteHabit, revokePlusGrant, grantPlus, setUserHidden, suspendUser, unsuspendUser } from "@/app/(admin)/admin/usuarios/actions";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { ActionTimeline } from "@/components/admin/summary";
import { ChallengesPanel, CheckinsPanel, GroupsPanel } from "@/components/admin/UserActivity";
import { AdminShell, Alert, Badge, Empty, Panel, UserAvatar, When } from "@/components/admin/ui";
import { Input } from "@/components/ui/Input";
import { adminMessage, canSuspend } from "@/lib/admin/actions";
import {
  CHECKIN_PAGE_SIZE,
  challengeHabitIds,
  checkinPage,
  checkinPhotoPaths,
  habitTotals,
  mapChallenges,
  mapCheckins,
  mapMemberships,
  memberCounts,
} from "@/lib/admin/activity";
import { formatUtc } from "@/lib/admin/format";
import { fetchAvatarSrcs } from "@/lib/admin/avatars";
import { requireAdmin } from "@/lib/admin/require-admin";
import { ACCOUNT_STATE_LABEL, accountState, detailOutcome, isUuid } from "@/lib/admin/users";
import { accountStateTone, avatarMap, entitlementTone, feedbackStatusTone, formatDay, giftEnd, isActiveGift, planLabel } from "@/lib/admin/view";
import { ENTITLEMENT_STATUS_LABEL, type EntitlementStatus } from "@/lib/admin/subscriptions";
import { FEEDBACK_KIND_LABEL, FEEDBACK_STATUS_LABEL, type FeedbackKind, type FeedbackStatus } from "@/lib/feedback/feedback";
import { habitKindLabel } from "@/lib/challenge-accept";
import { plusAccess } from "@/lib/subscription-access";
import { PROOF_SIGNED_SECONDS } from "@/lib/signed-url-state";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const ACTIVITY_CAP = 50;
export const metadata = { title: "Usuario", robots: { index: false, follow: false } };

const btn =
  "inline-flex h-11 w-full items-center justify-center gap-2 rounded-md px-4 text-body font-medium transition-colors duration-[120ms] sm:w-auto";
const btnPrimary = `${btn} bg-accent text-on-accent hover:bg-accent-hover`;
const btnSecondary = `${btn} border border-outline-strong bg-surface text-ink hover:bg-field`;

const GRANT_DURATIONS = [
  { value: "1", label: "1 mes" },
  { value: "3", label: "3 meses" },
  { value: "6", label: "6 meses" },
  { value: "12", label: "12 meses" },
  { value: "24", label: "24 meses" },
  { value: "36", label: "36 meses" },
  { value: "forever", label: "Para siempre" },
];

function Facts({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
      {items.map((i) => (
        <div key={i.label} className="flex items-baseline justify-between gap-3 border-b border-line py-2.5 last:border-b-0 sm:flex-col sm:items-start sm:gap-0.5">
          <dt className="shrink-0 text-small text-muted">{i.label}</dt>
          <dd className="min-w-0 break-words text-right text-body text-ink sm:text-left">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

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
  const page = checkinPage(sp.checkins);
  const from = (page - 1) * CHECKIN_PAGE_SIZE;
  const [auth, profile, habits, checkins, lastCheckin, entitlement, grants, feedback, actions, habitList] = await Promise.all([
    admin.auth.admin.getUserById(id),
    admin.from("profiles").select("username, first_name, last_name, deleted_at, discoverable, hidden_by_admin").eq("id", id).maybeSingle(),
    admin.from("habits").select("id", { count: "exact", head: true }).eq("user_id", id),
    admin.from("checkins").select("id", { count: "exact", head: true }).eq("user_id", id).is("rejected_at", null),
    admin.from("checkins").select("local_date").eq("user_id", id).is("rejected_at", null).order("local_date", { ascending: false }).limit(1),
    admin.from("subscription_entitlements").select("plan, status, expires_at").eq("user_id", id).maybeSingle(),
    admin.from("plus_grants").select("id, expires_at, reason, created_at, revoked_at").eq("user_id", id).order("created_at", { ascending: false }),
    admin.from("feedback").select("id, kind, body, status, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(20),
    admin.from("admin_actions").select("id, action, detail, created_at").eq("target_user_id", id).order("created_at", { ascending: false }).limit(50),
    admin.from("habits").select("id, name, log_type, archived_at, checkins(count)").eq("user_id", id).order("created_at", { ascending: false }),
  ]);

  // Activity (read-only, capped). One extra row tells whether there is a next page.
  const [checkinRes, challengeRes, membershipRes, debtRes] = await Promise.all([
    admin
      .from("checkins")
      .select("id, local_date, habit_id, photo_path, rejected_at, reject_reason, habits(name)")
      .eq("user_id", id)
      .order("local_date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(from, from + CHECKIN_PAGE_SIZE),
    admin
      .from("challenges")
      .select(
        "id, creator_id, rival_id, status, created_at, starts_on, weeks, fine_amount, stake_note, settled_at, cancelled_at, creator_habit_id, rival_habit_id, challenge_items(creator_habit_id, rival_habit_id, status)",
      )
      .or(`creator_id.eq.${id},rival_id.eq.${id}`)
      .order("created_at", { ascending: false })
      .limit(ACTIVITY_CAP),
    admin
      .from("group_members")
      .select("id, group_id, is_live, joined_at, left_at, left_reason, role, habit_id, groups(name, archived_at)")
      .eq("user_id", id)
      .order("joined_at", { ascending: false })
      .limit(ACTIVITY_CAP),
    admin
      .from("debts")
      .select("challenge_id, creditor_id, debtor_id, amount, paid_at")
      .or(`creditor_id.eq.${id},debtor_id.eq.${id}`)
      .is("paid_at", null)
      .limit(500),
  ]);
  const checkinRows = (checkinRes.data ?? []).slice(0, CHECKIN_PAGE_SIZE);
  const hasMoreCheckins = (checkinRes.data ?? []).length > CHECKIN_PAGE_SIZE;
  const challengeRows = challengeRes.data ?? [];
  const membershipRows = membershipRes.data ?? [];
  const rivalIds = [...new Set(challengeRows.map((c) => (c.creator_id === id ? c.rival_id : c.creator_id)))];
  const groupIds = [...new Set(membershipRows.map((m) => m.group_id))];
  const namedHabitIds = [
    ...new Set([...challengeHabitIds(challengeRows), ...membershipRows.flatMap((m) => (m.habit_id ? [m.habit_id] : []))]),
  ];
  const checkinDates = [...new Set(checkinRows.map((c) => c.local_date))];
  const checkinHabits = [...new Set(checkinRows.map((c) => c.habit_id))];

  const [stepRes, habitNameRes, liveRes, rivalRes] = await Promise.all([
    checkinRows.length > 0
      ? admin
          .from("checkin_items")
          .select("habit_id, local_date, photo_path")
          .eq("user_id", id)
          .in("local_date", checkinDates)
          .in("habit_id", checkinHabits)
          .not("photo_path", "is", null)
          .limit(300)
      : Promise.resolve({ data: [], error: null }),
    namedHabitIds.length > 0 ? admin.from("habits").select("id, name").in("id", namedHabitIds) : Promise.resolve({ data: [], error: null }),
    groupIds.length > 0
      ? admin.from("group_members").select("group_id").in("group_id", groupIds).eq("is_live", true).limit(2000)
      : Promise.resolve({ data: [], error: null }),
    rivalIds.length > 0
      ? admin.from("profiles").select("id, username, avatar_path, avatar_updated_at, avatar_preset").in("id", rivalIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  // Proof photos live in the private bucket: sign every listed path in ONE call, short-lived.
  const photoPaths = checkinPhotoPaths(checkinRows, stepRes.data ?? []);
  const signed: Record<string, string> = {};
  let photosFailed = Boolean(stepRes.error);
  if (photoPaths.length > 0) {
    const { data: urls, error: signError } = await admin.storage.from("proofs").createSignedUrls(photoPaths, PROOF_SIGNED_SECONDS);
    if (signError) photosFailed = true;
    for (const u of urls ?? []) if (u.path && !u.error && u.signedUrl) signed[u.path] = u.signedUrl;
  }
  const checkinItems = mapCheckins(checkinRows, stepRes.data ?? [], signed);
  const habitNames = new Map((habitNameRes.data ?? []).map((h) => [h.id, h.name]));
  const challengeItems = mapChallenges(challengeRows, id, habitNames, debtRes.data ?? []);
  const membershipItems = mapMemberships(membershipRows, memberCounts(liveRes.data ?? []), habitNames);
  const rivalAvatars = avatarMap(rivalRes.data);
  const people = new Map((rivalRes.data ?? []).map((p) => [p.id, { username: p.username, avatar: rivalAvatars.get(p.id) ?? null }]));
  const challengesFailed = Boolean(challengeRes.error || debtRes.error || habitNameRes.error || rivalRes.error);
  const groupsFailed = Boolean(membershipRes.error || liveRes.error || habitNameRes.error);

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
  const activeGrants = grantRows.filter((g) => isActiveGift(g, now));
  const pastGrants = grantRows.filter((g) => !activeGrants.includes(g));
  const fullName = prof ? `${prof.first_name} ${prof.last_name}`.trim() : "";
  const okMsg = adminMessage(sp.ok);
  const errMsg = okMsg ? null : adminMessage(sp.error);
  const canSuspendTarget = canSuspend(actorId, id, process.env.ADMIN_USER_IDS) === null;
  const canGrant = !lookupFailed && state !== "eliminada";
  const canToggleVisibility = canGrant && prof !== null;
  const hidden = prof?.hidden_by_admin === true;
  const privateByUser = prof?.discoverable === false && !hidden;
  const canSuspendNow = !lookupFailed && state === "activa" && canSuspendTarget;
  const canUnsuspend = !lookupFailed && state === "suspendida";
  const avatar = (await fetchAvatarSrcs(admin, [id])).get(id) ?? null;
  const handle = `@${prof?.username ?? "sin usuario"}`;

  return (
    <AdminShell back={{ href: "/admin/usuarios", label: "Usuarios" }} title={handle}>
      {okMsg ? <Alert tone="success">{okMsg}</Alert> : null}
      {errMsg ? <Alert tone="error">{errMsg}</Alert> : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Cuenta" id="cuenta">
            {lookupFailed ? (
              <Alert tone="error">No se pudo leer la cuenta.</Alert>
            ) : (
              <>
                <div className="flex items-center gap-4">
                  <UserAvatar size="L" zoom name={fullName || prof?.username || "?"} src={avatar?.src} preset={avatar?.preset} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[17px] font-semibold text-ink">{fullName || "—"}</p>
                    <p className="truncate text-small text-muted">{handle}</p>
                    <p className="truncate text-small text-muted">{user?.email ?? "—"}</p>
                  </div>
                  <Badge tone={accountStateTone(state)}>{ACCOUNT_STATE_LABEL[state]}</Badge>
                </div>
                <div className="mt-4">
                  <Facts
                    items={[
                      { label: "Nombre", value: fullName || "—" },
                      { label: "Email", value: user?.email ?? "—" },
                      { label: "Alta", value: <span title={formatUtc(user?.created_at)}>{formatDay(user?.created_at)}</span> },
                      { label: "Último acceso", value: <When iso={user?.last_sign_in_at} now={now} /> },
                      {
                        label: "Estado",
                        value: `${ACCOUNT_STATE_LABEL[state]}${state === "suspendida" ? ` hasta ${formatUtc(user?.banned_until)}` : ""}`,
                      },
                    ]}
                  />
                </div>
              </>
            )}
          </Panel>

          <Panel title="Actividad" id="actividad">
            {habits.error || checkins.error || lastCheckin.error ? (
              <Alert tone="error">No se pudo leer la actividad.</Alert>
            ) : (
              <dl className="grid grid-cols-3 gap-3">
                {[
                  { label: "Hábitos", value: String(habits.count ?? 0), mono: true },
                  { label: "Check-ins", value: String(checkins.count ?? 0), mono: true },
                  { label: "Último check-in", value: lastCheckin.data?.[0]?.local_date ? formatDay(lastCheckin.data[0].local_date) : "—", mono: false },
                ].map((s) => (
                  <div key={s.label} className="flex min-w-0 flex-col gap-1 rounded-md bg-field p-3">
                    <dt className="text-small text-muted">{s.label}</dt>
                    <dd className={s.mono ? "font-mono text-[24px] font-semibold leading-tight text-ink" : "text-body font-semibold leading-tight text-ink"}>
                      {s.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </Panel>

          <Panel title="Hábitos" id="habitos">
            {habitList.error ? (
              <Alert tone="error">No se pudieron leer los hábitos.</Alert>
            ) : (habitList.data ?? []).length === 0 ? (
              <Empty icon={<ListChecks size={22} />} title="Sin hábitos." />
            ) : (
              <ul className="flex flex-col gap-2">
                {(habitList.data ?? []).map((h) => (
                  <li key={h.id} className="rounded-md border border-line p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 break-words text-body font-semibold text-ink">{h.name}</span>
                      {h.archived_at ? <Badge tone="neutral">Archivado</Badge> : null}
                    </div>
                    <p className="mt-1 text-small text-muted">
                      {habitKindLabel(h.log_type)} · <span className="font-mono">{h.checkins?.[0]?.count ?? 0}</span> check-ins
                    </p>
                    <form action={adminDeleteHabit} className="mt-2">
                      <input type="hidden" name="userId" value={id} />
                      <input type="hidden" name="habitId" value={h.id} />
                      <ConfirmSubmit
                        trigger="Eliminar hábito"
                        question={`¿Eliminar «${h.name}» para siempre?`}
                        detail="Se borran sus check-ins y fotos."
                        confirmLabel="Sí, eliminar"
                      />
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <CheckinsPanel
            failed={Boolean(checkinRes.error)}
            photosFailed={photosFailed}
            items={checkinItems}
            totals={habitList.error ? null : habitTotals(habitList.data ?? [])}
            page={page}
            hasMore={hasMoreCheckins}
            pageHref={(n) => `/admin/usuarios/${id}${n > 1 ? `?checkins=${n}` : ""}#checkins`}
            userId={id}
          />

          <ChallengesPanel failed={challengesFailed} items={challengeItems} people={people} capped={challengeRows.length >= ACTIVITY_CAP} />

          <GroupsPanel failed={groupsFailed} items={membershipItems} capped={membershipRows.length >= ACTIVITY_CAP} />

          <Panel title="Plus y suscripción" id="suscripcion">
            {entitlement.error || grants.error ? (
              <Alert tone="error">No se pudo leer la suscripción.</Alert>
            ) : (
              <Facts
                items={[
                  {
                    label: "Google Play",
                    value: entitlement.data ? (
                      <span className="inline-flex flex-wrap items-center justify-end gap-2 sm:justify-start">
                        {planLabel(entitlement.data.plan)}
                        <Badge tone={entitlementTone(entitlement.data.status)}>
                          {ENTITLEMENT_STATUS_LABEL[entitlement.data.status as EntitlementStatus] ?? entitlement.data.status}
                        </Badge>
                        <span className="text-small text-muted">vence {formatUtc(entitlement.data.expires_at)}</span>
                      </span>
                    ) : (
                      "Sin suscripción"
                    ),
                  },
                  {
                    label: "Acceso Plus",
                    value: (
                      <span className="inline-flex flex-wrap items-center justify-end gap-2 sm:justify-start">
                        <Badge tone={access.hasPlus ? "accent" : "neutral"}>{access.hasPlus ? "Sí" : "No"}</Badge>
                        {access.giftedForever ? <span className="text-small text-muted">Regalo sin vencimiento</span> : null}
                        {access.giftedUntil ? (
                          <span className="text-small text-muted" title={formatUtc(access.giftedUntil)}>
                            Regalo {giftEnd(access.giftedUntil)}
                          </span>
                        ) : null}
                      </span>
                    ),
                  },
                ]}
              />
            )}

            <section aria-labelledby="regalos" className="mt-5">
              <h3 id="regalos" className="section-label text-muted">Regalos</h3>
              <div className="mt-2">
                {grants.error ? (
                  <Alert tone="error">No se pudieron leer los regalos.</Alert>
                ) : grantRows.length === 0 ? (
                  <p className="text-body text-muted">Sin regalos.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {activeGrants.map((g) => (
                      <li key={g.id} className="rounded-md border border-line p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="accent">Activo</Badge>
                          <span className="text-small text-ink" title={formatUtc(g.expires_at)}>
                            {giftEnd(g.expires_at)}
                          </span>
                        </div>
                        <p className="mt-1.5 break-words text-body text-ink">{g.reason}</p>
                        <form action={revokePlusGrant} className="mt-2">
                          <input type="hidden" name="userId" value={id} />
                          <input type="hidden" name="grantId" value={g.id} />
                          <ConfirmSubmit trigger="Revocar" triggerTone="secondary" question={`¿Quitarle Plus a ${handle}?`} confirmLabel="Sí, revocar" />
                        </form>
                      </li>
                    ))}
                    {pastGrants.map((g) => (
                      <li key={g.id} className="flex flex-wrap items-center gap-2 rounded-md bg-field px-3 py-2.5">
                        <Badge tone="neutral">{g.revoked_at ? "Revocado" : "Vencido"}</Badge>
                        <span className="text-small text-muted" title={formatUtc(g.revoked_at ?? g.expires_at)}>
                          {formatDay(g.revoked_at ?? g.expires_at)}
                        </span>
                        <span className="min-w-0 basis-full break-words text-small text-ink sm:basis-auto">{g.reason}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </Panel>

          <Panel title="Reportes" id="reportes">
            {feedback.error ? (
              <Alert tone="error">No se pudieron leer los reportes.</Alert>
            ) : (feedback.data ?? []).length === 0 ? (
              <Empty icon={<ChatCircleText size={22} />} title="Sin reportes." />
            ) : (
              <ul className="flex flex-col gap-2">
                {(feedback.data ?? []).map((f) => (
                  <li key={f.id} className="rounded-md border border-line p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-small font-semibold text-ink">{FEEDBACK_KIND_LABEL[f.kind as FeedbackKind] ?? f.kind}</span>
                      <Badge tone={feedbackStatusTone(f.status)}>{FEEDBACK_STATUS_LABEL[f.status as FeedbackStatus] ?? f.status}</Badge>
                      <When iso={f.created_at} now={now} className="ml-auto text-small text-muted" />
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap break-words text-body text-ink">{f.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Historial de acciones" id="historial">
            {actions.error ? (
              <Alert tone="error">No se pudo leer el historial.</Alert>
            ) : (actions.data ?? []).length === 0 ? (
              <Empty icon={<ClockCounterClockwise size={22} />} title="Sin acciones." />
            ) : (
              <ActionTimeline now={now} items={(actions.data ?? []).map((a) => ({ ...a, target: null }))} />
            )}
          </Panel>
        </div>

        <section
          aria-label="Acciones"
          data-slot="admin-actions"
          className="flex flex-col gap-5 rounded-lg border border-line bg-surface p-4 shadow-card sm:p-5 lg:sticky lg:top-6"
        >
          <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ink">Acciones</h2>
          {!canGrant && !canSuspendNow && !canUnsuspend ? (
            <p className="text-body text-muted">No hay acciones disponibles para esta cuenta.</p>
          ) : null}

          {canToggleVisibility ? (
            <form action={setUserHidden} className="flex flex-col gap-3">
              <h3 className="flex items-center gap-2 text-body font-semibold text-ink">
                {hidden ? <EyeSlash size={18} weight="fill" aria-hidden className="text-accent" /> : <Eye size={18} weight="fill" aria-hidden className="text-accent" />}
                Visibilidad
              </h3>
              <input type="hidden" name="userId" value={id} />
              <input type="hidden" name="hidden" value={hidden ? "false" : "true"} />
              <p className="flex items-center gap-2 text-body text-ink">
                <Badge tone={hidden ? "neutral" : "accent"}>{hidden ? "Oculta por admin" : "Visible"}</Badge>
              </p>
              <p className="text-small text-muted">
                No aparece en sugerencias ni búsqueda de amigos y no cuenta en el Resumen. Sigue pudiendo iniciar sesión.
              </p>
              {privateByUser ? <p className="text-small text-muted">Oculta en búsquedas (por el usuario)</p> : null}
              <button type="submit" className={btnSecondary}>
                {hidden ? "Mostrar cuenta" : "Ocultar cuenta"}
              </button>
            </form>
          ) : null}

          {canGrant ? (
            <form action={grantPlus} className="flex flex-col gap-3">
              <h3 className="flex items-center gap-2 text-body font-semibold text-ink">
                <Gift size={18} weight="fill" aria-hidden className="text-accent" />
                Regalar Plus
              </h3>
              <input type="hidden" name="userId" value={id} />
              <div className="flex flex-col gap-2">
                <label htmlFor="grant-months" className="text-small text-ink">
                  Duración
                </label>
                <select
                  id="grant-months"
                  name="months"
                  defaultValue="1"
                  required
                  className="h-11 w-full rounded-md border border-outline-strong bg-paper px-3 text-body text-ink"
                >
                  {GRANT_DURATIONS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <Input id="grant-reason" label="Motivo" type="text" name="reason" maxLength={120} required />
              <p className="text-small text-muted">Se suma al regalo activo. «Para siempre» no vence hasta que lo revoques.</p>
              <button type="submit" className={btnPrimary}>
                Regalar Plus
              </button>
            </form>
          ) : null}

          {canUnsuspend ? (
            <form action={unsuspendUser} className="flex flex-col gap-3 border-t border-line pt-5">
              <input type="hidden" name="userId" value={id} />
              <p className="text-small text-muted">La cuenta está suspendida. Al reactivarla, la persona puede volver a entrar.</p>
              <button type="submit" className={btnSecondary}>
                Reactivar
              </button>
            </form>
          ) : null}

          {canSuspendNow ? (
            <form action={suspendUser} className="flex flex-col gap-3 rounded-md border border-alert/40 bg-alert-soft/50 p-4">
              <h3 className="flex items-center gap-2 text-body font-semibold text-alert-text">
                <Prohibit size={18} weight="bold" aria-hidden />
                Suspender cuenta
              </h3>
              <p className="text-small text-ink">Bloquea el acceso y cierra sus sesiones. Puedes reactivarla después.</p>
              <input type="hidden" name="userId" value={id} />
              <Input id="suspend-reason" label="Motivo" type="text" name="reason" maxLength={200} required />
              <ConfirmSubmit
                trigger="Suspender"
                question={`¿Suspender a ${handle}?`}
                detail="Se cierran sus sesiones y no podrá entrar hasta que la reactives."
                confirmLabel="Sí, suspender"
              />
            </form>
          ) : null}
        </section>
      </div>
    </AdminShell>
  );
}
