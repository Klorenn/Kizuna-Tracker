import { CaretLeft, Check, CheckCircle, Clock, Warning } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { OfflineLink } from "@/components/OfflineLink";
import { notFound, redirect } from "next/navigation";
import { CatJump } from "@/components/brand/CatJump";
import { ActivityHeatmap } from "@/components/profile/ActivityHeatmap";
import { CancelChallengeButton, DeleteChallengeButton, Pill } from "@/components/ChallengeCard";
import { FeedItem } from "@/components/FeedItem";
import { RejectPhotoButton } from "@/components/RejectSheet";
import { ChallengeItemRow } from "@/components/ChallengeItemRow";
import { Avatar } from "@/components/ui/Avatar";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/SectionHeader";
import type { HabitColor } from "@/domain/habit-colors";
import { formatCLP } from "@/domain/ledger";
import { stakeLabel } from "@/lib/challenge-form";
import { streakText } from "@/lib/profile-view";
import { createServerClient } from "@/lib/supabase/server";
import { loadChallengeDetail, photoWindow } from "./reto-data";

export const metadata: Metadata = { title: "Reto" };

const SIGNED_SECONDS = 300;

/** Period progress in the player's habit color (empty segments stay neutral). */
function Stat({ label, value, unit }: { label: string; value: number; unit?: "days" | "weeks" }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 p-4">
      <p className="truncate text-small text-muted">{label}</p>
      <p className="flex items-baseline gap-1.5">
        <span className="font-mono text-[28px] font-semibold leading-none tracking-[-0.02em] text-ink">{value}</span>
        {unit ? <span className="text-small text-muted">{streakText(value, unit)}</span> : null}
      </p>
    </div>
  );
}

function Segments({ done, total, color }: { done: number; total: number; color: HabitColor }) {
  return (
    <div className="flex gap-[6px]" data-habit-color={color}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-[6px] flex-1 rounded-[3px] ${i < done ? "bg-(--habit)" : "bg-ink-soft"}`} />
      ))}
    </div>
  );
}

export default async function RetoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/bienvenida");

  const c = await loadChallengeDetail(supabase, user.id, id);
  if (!c) notFound();
  if (c.state === "list") redirect("/retos");
  const { other } = c;
  const now = new Date();

  const paths = c.photos.flatMap((k) => (k.path ? [k.path] : []));
  const signed = paths.length
    ? await supabase.storage.from("proofs").createSignedUrls(paths, SIGNED_SECONDS)
    : { data: [] };
  const urlByPath = new Map(
    (signed.data ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])),
  );

  const statusPill = c.active ? (
    <Pill tone="accent" icon={<Check size={14} weight="light" aria-hidden />}>
      {c.statusLabel}
    </Pill>
  ) : (
    <Pill icon={<Clock size={14} weight="light" aria-hidden />}>{c.statusLabel}</Pill>
  );

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-1">
      <OfflineLink href="/retos" className="flex h-11 items-center gap-1 text-[17px] text-accent">
        <CaretLeft size={20} weight="light" aria-hidden />
        Retos
      </OfflineLink>
      <h1 className="text-display font-semibold text-ink">
        {c.title}
        {c.moreLabel ? <span className="text-muted"> {c.moreLabel}</span> : null}
      </h1>
      <div className="flex items-center gap-2">
        {statusPill}
        <p className="flex-1 text-small text-muted">{c.subtitle}</p>
      </div>
      {c.iWon ? (
        <p className="flex items-center gap-2 text-body font-medium text-ink">
          <CatJump width={48} once />
          Ganaste este reto
        </p>
      ) : null}

      <SectionHeader label={c.weekly ? "Esta semana" : "Hoy"} action={c.closesLabel ?? undefined} />
      <Card accent className="flex flex-col gap-5 p-4 pl-[19px]">
        {c.bars.map((b) => (
          <div key={b.id} className="flex flex-col gap-4">
            {c.bars.length > 1 ? <p className="text-small font-medium text-ink">{b.name}</p> : null}
            {b.startsLabel ? (
              <p className="text-small text-muted">{b.startsLabel}</p>
            ) : (
              [
                { name: "Tú", ...b.mine, ...c.me },
                { name: other, ...b.theirs, ...c.them },
              ].map((row) => (
                <div key={row.name} className="flex items-center gap-3">
                  <Avatar name={row.name} src={row.src} preset={row.preset} />
                  <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
                    <div className="flex items-center gap-2">
                      <p className="flex-1 text-body font-medium text-ink">{row.name}</p>
                      <p className="text-small text-muted">
                        {row.done} de {b.target}
                      </p>
                    </div>
                    <Segments done={row.done} total={b.target} color={row.color} />
                  </div>
                </div>
              ))
            )}
          </div>
        ))}
        {c.bars.length === 0 ? <p className="text-small text-muted">Sin sub-retos activos.</p> : null}
      </Card>

      {c.pending.length > 0 && c.active ? (
        <>
          <SectionHeader label="Sub-retos pendientes" />
          <Card className="divide-y divide-line px-4">
            {c.pending.map((item) => (
              <ChallengeItemRow key={item.id} otherName={other} habits={c.myHabits} item={item} />
            ))}
          </Card>
        </>
      ) : null}
      {c.canAddItem ? (
        <OfflineLink href={`/retos/nuevo?reto=${c.id}`} className="text-small text-accent">
          Agregar sub-reto
        </OfflineLink>
      ) : null}

      {c.hasPhotos && c.active ? (
        <>
          <SectionHeader label={c.photosLabel} action={c.photosPending ? "Pendiente" : undefined} />
          {c.photos.length === 0 ? (
            <Card className="p-4">
              <p className="text-body text-muted">{other} aún no sube fotos en este reto.</p>
            </Card>
          ) : (
            c.photos.map((k) => {
              const { rejectable, note } = photoWindow(k.createdAt, now);
              return (
                <div key={k.id} className="flex flex-col gap-3">
                  <FeedItem
                    entry={{
                      id: k.id,
                      who: k.who,
                      habit: k.when,
                      icon: "target",
                      when: "",
                      photoUrl: k.path ? (urlByPath.get(k.path) ?? null) : null,
                      note,
                    }}
                  />
                  {k.duplicate ? (
                    <p className="flex items-center gap-2 text-small text-ink">
                      <Warning size={16} weight="light" className="shrink-0 text-alert" aria-hidden />
                      Foto repetida
                    </p>
                  ) : null}
                  {rejectable ? (
                    <RejectPhotoButton checkinId={k.id} ownerName={other} rejectedCount={c.rejectedByMe} />
                  ) : null}
                </div>
              );
            })
          )}
        </>
      ) : null}

      {c.activity || c.headToHead ? (
        <>
          <SectionHeader label="Estadísticas" />
          <Card>
            {c.activity ? (
              <div className={`grid ${c.activity.theirs ? "grid-cols-2 divide-x divide-line" : "grid-cols-1"}`}>
                <Stat label="Tu racha" value={c.activity.mine.value} unit={c.activity.mine.unit} />
                {c.activity.theirs ? (
                  <Stat label={`Racha de ${other}`} value={c.activity.theirs.value} unit={c.activity.theirs.unit} />
                ) : null}
              </div>
            ) : null}
            {c.headToHead ? (
              <div className={`grid grid-cols-2 divide-x divide-line ${c.activity ? "border-t border-line" : ""}`}>
                <Stat label="Le ganaste" value={c.headToHead.won} />
                <Stat label="Te ganó" value={c.headToHead.lost} />
              </div>
            ) : null}
          </Card>
          {c.activity ? (
            <Card className="flex flex-col gap-5 p-4">
              <p className="text-small text-muted">12 semanas</p>
              <div className="flex flex-col gap-2">
                <p className="text-small font-medium text-ink">Tú</p>
                <ActivityHeatmap grid={c.activity.mineGrid} today={c.today} />
              </div>
              {c.activity.theirsGrid ? (
                <div className="flex flex-col gap-2">
                  <p className="text-small font-medium text-ink">{other}</p>
                  <ActivityHeatmap grid={c.activity.theirsGrid} today={c.today} />
                </div>
              ) : null}
            </Card>
          ) : null}
        </>
      ) : null}

      {c.fine > 0 ? (
        <>
          <SectionHeader label="Saldo del reto" />
          <div className="flex gap-3">
            <Card className="flex flex-1 flex-col gap-1 p-4">
              <p className="text-small text-muted">Total adeudado</p>
              <p className="text-title font-semibold text-ink">{formatCLP(c.balance)}</p>
              <p className="text-small text-muted">{c.balanceCaption}</p>
            </Card>
            {c.hasPhotos ? (
              <Card className="flex flex-1 flex-col gap-1 p-4">
                <p className="text-small text-muted">Fotos rechazadas</p>
                <p className="text-title font-semibold text-ink">{c.rejectedByMe + c.rejectedByOther}</p>
                <p className="text-small text-muted">
                  Tú {c.rejectedByMe} · {other} {c.rejectedByOther}
                </p>
              </Card>
            ) : null}
          </div>
          <OfflineLink href="/deudas" className="text-small text-accent">
            Ver deudas
          </OfflineLink>
        </>
      ) : (
        <>
          <SectionHeader label="Si no cumples" />
          <div className="flex gap-3">
            <Card className="flex flex-1 flex-col gap-1 p-4">
              <p className="text-title font-semibold text-ink">{stakeLabel(c.fine, c.stakeNote)}</p>
              <p className="text-small text-muted">Queda anotado en el historial. No entra en Deudas.</p>
            </Card>
            {c.hasPhotos ? (
              <Card className="flex flex-1 flex-col gap-1 p-4">
                <p className="text-small text-muted">Fotos rechazadas</p>
                <p className="text-title font-semibold text-ink">{c.rejectedByMe + c.rejectedByOther}</p>
                <p className="text-small text-muted">
                  Tú {c.rejectedByMe} · {other} {c.rejectedByOther}
                </p>
              </Card>
            ) : null}
          </div>
        </>
      )}

      {c.rejectedMine.length > 0 ? (
        <>
          <SectionHeader label="Tus fotos rechazadas" />
          <Card className="divide-y divide-line px-4">
            {c.rejectedMine.map((k) => (
              <div key={k.id} className="flex flex-col gap-[2px] py-3">
                <p className="text-body font-medium text-ink">
                  {k.reason}
                </p>
                <p className="text-small text-muted">
                  Foto de {k.day} · no cuenta para el reto
                </p>
              </div>
            ))}
          </Card>
        </>
      ) : null}

      <SectionHeader label="Historial de fallas" />
      <Card className="divide-y divide-line px-4 py-1">
        {c.history.length === 0 ? (
          <p className="py-3 text-body text-muted">Aún no hay períodos cerrados.</p>
        ) : (
          c.history.map(({ start, label, summary, debt }) => (
            <div key={start} className="flex items-center gap-3 py-3">
              <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
                <p className="text-body font-medium text-ink">
                  {label}
                </p>
                <p className="text-small text-muted">{summary}</p>
              </div>
              {debt ? (
                <>
                  <p className="font-mono text-[15px] font-medium text-ink">{formatCLP(debt.amount)}</p>
                  <Pill
                    icon={
                      debt.paid ? (
                        <CheckCircle size={14} weight="light" aria-hidden />
                      ) : (
                        <Clock size={14} weight="light" aria-hidden />
                      )
                    }
                  >
                    {debt.paid ? "Pagada" : "Pendiente"}
                  </Pill>
                </>
              ) : null}
            </div>
          ))
        )}
      </Card>

      {c.canEdit ? (
        <ButtonLink href={`/retos/${c.id}/editar`} variant="secondary">
          Editar reto
        </ButtonLink>
      ) : null}
      {c.active ? (
        <CancelChallengeButton
          id={c.id}
          otherName={other}
          requestedByMe={c.cancelRequestedByMe}
          requestedByOther={c.cancelRequestedByOther}
        />
      ) : null}
      {c.canDelete ? <DeleteChallengeButton id={c.id} otherName={other} leave /> : null}
    </main>
  );
}
