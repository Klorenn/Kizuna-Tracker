import { CalendarCheck, Sword, UsersThree } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { adminDeleteCheckin } from "@/app/(admin)/admin/usuarios/actions";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { Alert, Badge, Empty, Panel, UserAvatar } from "@/components/admin/ui";
import { formatCLP } from "@/domain/ledger";
import type { AdminChallenge, AdminCheckin, AdminMembership, HabitTotal } from "@/lib/admin/activity";
import { formatUtc } from "@/lib/admin/format";
import { formatDay, type AdminAvatar } from "@/lib/admin/view";

/** Activity cards for /admin/usuarios/[id]. Data is read and mapped by the page; this only renders. */

function Thumb({ src, label }: { src: string; label: string }) {
  return (
    <a href={src} target="_blank" rel="noreferrer" className="block shrink-0 overflow-hidden rounded-md border border-line">
      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed url from the private proofs bucket */}
      <img src={src} alt={label} width={56} height={56} loading="lazy" className="size-14 object-cover" />
    </a>
  );
}

export function CheckinsPanel({
  failed,
  photosFailed,
  items,
  totals,
  page,
  hasMore,
  pageHref,
  userId,
}: {
  failed: boolean;
  photosFailed: boolean;
  items: AdminCheckin[];
  totals: HabitTotal[] | null;
  page: number;
  hasMore: boolean;
  pageHref: (page: number) => string;
  userId: string;
}) {
  const withCheckins = (totals ?? []).filter((t) => t.count > 0);
  return (
    <Panel title="Check-ins" id="checkins" description={page > 1 ? `Página ${page}` : "Los 30 más recientes."}>
      {failed ? (
        <Alert tone="error">No se pudieron leer los check-ins.</Alert>
      ) : items.length === 0 ? (
        <Empty icon={<CalendarCheck size={22} />} title={page > 1 ? "No hay más check-ins." : "Sin check-ins."} />
      ) : (
        <>
          {photosFailed ? <Alert tone="error" className="mb-3">No se pudieron cargar las fotos.</Alert> : null}
          <ul className="flex flex-col divide-y divide-line">
            {items.map((c) => (
              <li key={c.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="min-w-0 break-words text-body font-semibold text-ink">{c.habitName}</span>
                    {c.rejected ? <Badge tone="danger">Rechazado</Badge> : null}
                  </div>
                  <p className="text-small text-muted">
                    <time dateTime={c.date}>{formatDay(c.date)}</time>
                    {c.rejectReason ? ` · ${c.rejectReason}` : ""}
                  </p>
                </div>
                {c.photo || c.steps.length > 0 || c.hasPhoto ? (
                  <div className="flex min-w-0 flex-col items-end gap-2">
                    {c.photo || c.steps.length > 0 ? (
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {c.photo ? <Thumb src={c.photo} label={`Foto de ${c.habitName}, ${formatDay(c.date)}`} /> : null}
                        {c.steps.map((s, i) => (
                          <Thumb key={s} src={s} label={`Paso ${i + 1} de ${c.habitName}, ${formatDay(c.date)}`} />
                        ))}
                      </div>
                    ) : null}
                    {c.hasPhoto ? (
                      <form action={adminDeleteCheckin} className="w-full max-w-xs">
                        <input type="hidden" name="userId" value={userId} />
                        <input type="hidden" name="checkinId" value={c.id} />
                        <ConfirmSubmit
                          trigger="Eliminar foto"
                          question={`¿Eliminar la foto de «${c.habitName}» del ${formatDay(c.date)}?`}
                          detail="El hábito queda pendiente y hay que hacerlo de nuevo."
                          confirmLabel="Sí, eliminar"
                        />
                      </form>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
      {!failed && (page > 1 || hasMore) ? (
        <nav aria-label="Páginas de check-ins" className="mt-3 flex items-center justify-between gap-3">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="inline-flex h-11 items-center text-body font-medium text-accent">
              Más recientes
            </Link>
          ) : (
            <span />
          )}
          {hasMore ? (
            <Link href={pageHref(page + 1)} className="inline-flex h-11 items-center text-body font-medium text-accent">
              Ver más
            </Link>
          ) : null}
        </nav>
      ) : null}

      <section aria-labelledby="checkin-totals" className="mt-5">
        <h3 id="checkin-totals" className="section-label text-muted">
          Por hábito
        </h3>
        {totals === null ? (
          <Alert tone="error" className="mt-2">No se pudieron leer los totales.</Alert>
        ) : withCheckins.length === 0 ? (
          <p className="mt-2 text-body text-muted">Sin check-ins todavía.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1">
            {withCheckins.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 rounded-md bg-field px-3 py-2">
                <span className="min-w-0 truncate text-body text-ink">
                  {t.name}
                  {t.archived ? <span className="text-small text-muted"> · archivado</span> : null}
                </span>
                <span className="font-mono text-body font-semibold text-ink">{t.count}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Panel>
  );
}

export function ChallengesPanel({
  failed,
  items,
  people,
  capped,
}: {
  failed: boolean;
  items: AdminChallenge[];
  people: Map<string, { username: string | null; avatar: AdminAvatar | null }>;
  capped: boolean;
}) {
  return (
    <Panel title="Retos" id="retos">
      {failed ? (
        <Alert tone="error">No se pudieron leer los retos.</Alert>
      ) : items.length === 0 ? (
        <Empty icon={<Sword size={22} />} title="Sin retos." />
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((c) => {
            const rival = people.get(c.rivalId);
            const handle = rival?.username ? `@${rival.username}` : "desconocido";
            return (
              <li key={c.id} className="rounded-md border border-line p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/admin/usuarios/${c.rivalId}`}
                    className="-my-1 flex min-h-11 min-w-0 items-center gap-2 rounded-md pr-1 text-body font-semibold text-ink hover:text-accent"
                  >
                    <UserAvatar name={rival?.username ?? "?"} src={rival?.avatar?.src} preset={rival?.avatar?.preset} size="S" />
                    <span className="truncate">
                      <span className="sr-only">Contra </span>
                      {handle}
                    </span>
                  </Link>
                  <Badge tone={c.tone}>{c.statusLabel}</Badge>
                  <span className="ml-auto text-small text-muted">{c.role === "creador" ? "Lo creó" : "Lo invitaron"}</span>
                </div>
                <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 text-small sm:grid-cols-2">
                  <div className="flex gap-1.5">
                    <dt className="text-muted">Sus hábitos:</dt>
                    <dd className="min-w-0 break-words text-ink">{c.myHabits.join(", ") || "—"}</dd>
                  </div>
                  <div className="flex gap-1.5">
                    <dt className="text-muted">Del rival:</dt>
                    <dd className="min-w-0 break-words text-ink">{c.rivalHabits.join(", ") || "—"}</dd>
                  </div>
                  <div className="flex gap-1.5">
                    <dt className="text-muted">Fechas:</dt>
                    <dd className="text-ink">
                      {c.startsOn ? `${formatDay(c.startsOn)} – ${formatDay(c.endsOn)}` : <span title={formatUtc(c.createdAt)}>propuesto el {formatDay(c.createdAt)}</span>}
                    </dd>
                  </div>
                  <div className="flex gap-1.5">
                    <dt className="text-muted">{c.stakeLabel}:</dt>
                    <dd className="min-w-0 break-words text-ink">{c.stake}</dd>
                  </div>
                  {c.owes > 0 || c.owed > 0 ? (
                    <div className="flex gap-1.5 sm:col-span-2">
                      <dt className="text-muted">Deudas sin pagar:</dt>
                      <dd className="text-ink">
                        {[c.owes > 0 ? `debe ${formatCLP(c.owes)}` : null, c.owed > 0 ? `le deben ${formatCLP(c.owed)}` : null].filter(Boolean).join(" · ")}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </li>
            );
          })}
        </ul>
      )}
      {capped ? <p className="mt-3 text-small text-muted">Mostrando los 50 más recientes.</p> : null}
    </Panel>
  );
}

export function GroupsPanel({ failed, items, capped }: { failed: boolean; items: AdminMembership[]; capped: boolean }) {
  return (
    <Panel title="Grupos" id="grupos">
      {failed ? (
        <Alert tone="error">No se pudieron leer los grupos.</Alert>
      ) : items.length === 0 ? (
        <Empty icon={<UsersThree size={22} />} title="Sin grupos." />
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((g) => (
            <li key={g.id} className="rounded-md border border-line p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 break-words text-body font-semibold text-ink">{g.name}</span>
                <Badge tone={g.tone}>{g.stateLabel}</Badge>
                {g.admin ? <Badge tone="outline">Admin</Badge> : null}
              </div>
              <p className="mt-1 text-small text-muted">
                <span className="font-mono">{g.members}</span> {g.members === 1 ? "miembro activo" : "miembros activos"}
                {" · "}
                <span title={formatUtc(g.joinedAt)}>entró el {formatDay(g.joinedAt)}</span>
                {g.leftAt ? (
                  <>
                    {" · "}
                    <span title={formatUtc(g.leftAt)}>salió el {formatDay(g.leftAt)}</span>
                  </>
                ) : null}
              </p>
              <p className="mt-0.5 text-small text-muted">Hábito: {g.habitName ? <span className="text-ink">{g.habitName}</span> : "sin hábito vinculado"}</p>
            </li>
          ))}
        </ul>
      )}
      {capped ? <p className="mt-3 text-small text-muted">Mostrando los 50 más recientes.</p> : null}
    </Panel>
  );
}
