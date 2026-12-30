import { useLocalSearchParams } from "expo-router";
import { useEffect, type ReactNode } from "react";
import { View } from "react-native";
import { photoWindow } from "@/app/(app)/retos/[id]/reto-data";
import { formatCLP } from "@/domain/ledger";
import { stakeLabel } from "@/lib/challenge-form";
import { streakText } from "@/lib/profile-view";
import { Cat } from "../components/Cat";
import { useSaved } from "../data/use-saved";
import { FeedItem } from "../friends/FeedItem";
import { RejectPhotoButton } from "../friends/RejectSheet";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { ActivityHeatmap } from "../profile/ActivityHeatmap";
import { useTheme } from "../theme/ThemeProvider";
import { Avatar, Button, Card, ListCard, Screen, TextButton, Txt } from "../ui";
import { CancelChallengeButton, DeleteChallengeButton, Pill } from "./ChallengeCard";
import { ChallengeItemRow } from "./ChallengeItemRow";
import { reto, type Detail } from "./load";
import { ChallengeGone, Section, useGoTo, useRefreshOnFocus } from "./parts";

export function RetoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const saved = useSaved(["retos", id], reto(id));
  useRefreshOnFocus(saved);
  const goTo = useGoTo();
  const d = saved.data;
  // proposed or declined: it is answered on its card, as on the web
  const onList = d?.state === "list";
  useEffect(() => {
    if (onList) goTo("/retos");
  }, [onList, goTo]);
  const title = d?.state === "open" ? [d.title, d.moreLabel].filter(Boolean).join(" ") : "Reto";
  return (
    <Screen title={title} back="/retos" saved={saved}>
      {d === null ? <ChallengeGone /> : null}
      {d?.state === "open" ? <Reto c={d} /> : null}
    </Screen>
  );
}

const Row = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: "row", gap: 12 }}>{children}</View>;

/** A figure with its caption, half of the width when it has a neighbour. */
function Figure({ label, value, note }: { label?: string; value: string; note: string }) {
  return (
    <Card style={{ flex: 1, gap: 4, padding: 16 }}>
      {label ? <Txt v="small" color="muted">{label}</Txt> : null}
      <Txt v="title">{value}</Txt>
      <Txt v="small" color="muted">{note}</Txt>
    </Card>
  );
}

function Stat({ label, value, unit, divided }: { label: string; value: number; unit?: "days" | "weeks"; divided?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 6, padding: 16, borderLeftWidth: divided ? 1 : 0, borderLeftColor: colors.line }}>
      <Txt v="small" color="muted" numberOfLines={1}>{label}</Txt>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
        <Txt v="mono" style={{ fontSize: 28, lineHeight: 34 }}>{value}</Txt>
        {unit ? <Txt v="small" color="muted">{streakText(value, unit)}</Txt> : null}
      </View>
    </View>
  );
}

function Player({ name, src, preset, done, target, color }: { name: string; src: string | null; preset: number | null; done: number; target: number; color: string }) {
  const { colors, habitColor } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Avatar name={name} src={src} preset={preset} />
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Txt v="bodyMedium" style={{ flex: 1 }}>{name}</Txt>
          <Txt v="small" color="muted">{`${done} de ${target}`}</Txt>
        </View>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {Array.from({ length: target }, (_, i) => (
            <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i < done ? habitColor(color) : colors.inkSoft }} />
          ))}
        </View>
      </View>
    </View>
  );
}

function Reto({ c }: { c: Detail }) {
  const { colors } = useTheme();
  const open = useOpen();
  const { other } = c;
  const rejected = c.hasPhotos ? <Figure label="Fotos rechazadas" value={String(c.rejectedByMe + c.rejectedByOther)} note={`Tú ${c.rejectedByMe} · ${other} ${c.rejectedByOther}`} /> : null;
  return (
    <>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Pill tone={c.active ? "accent" : "field"} icon={c.active ? "check" : "clock"}>{c.statusLabel}</Pill>
          <Txt v="small" color="muted" style={{ flex: 1 }}>{c.subtitle}</Txt>
        </View>
        {c.iWon ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Cat accent={colors.cat} size={48} asset="jump" />
            <Txt v="bodyMedium">Ganaste este reto</Txt>
          </View>
        ) : null}
      </View>

      <Section label={c.weekly ? "Esta semana" : "Hoy"} note={c.closesLabel}>
        <Card bar={colors.accent} style={{ gap: 20, padding: 16, paddingLeft: 19 }}>
          {c.bars.map((b) => (
            <View key={b.id} style={{ gap: 16 }}>
              {c.bars.length > 1 ? <Txt v="smallMedium">{b.name}</Txt> : null}
              {b.startsLabel ? (
                <Txt v="small" color="muted">{b.startsLabel}</Txt>
              ) : (
                <>
                  <Player name="Tú" {...c.me} {...b.mine} target={b.target} />
                  <Player name={other} {...c.them} {...b.theirs} target={b.target} />
                </>
              )}
            </View>
          ))}
          {c.bars.length === 0 ? <Txt v="small" color="muted">Sin sub-retos activos.</Txt> : null}
        </Card>
        {c.pending.length > 0 && c.active ? (
          <Section label="Sub-retos pendientes">
            <ListCard>
              {c.pending.map((item) => (
                <View key={item.id} style={{ paddingHorizontal: 16 }}>
                  <ChallengeItemRow item={item} otherName={other} habits={c.myHabits} />
                </View>
              ))}
            </ListCard>
          </Section>
        ) : null}
        {c.canAddItem ? <TextButton label="Agregar sub-reto" onPress={() => open(`/retos/nuevo?reto=${c.id}`)} /> : null}
      </Section>

      {c.hasPhotos && c.active ? <Photos c={c} /> : null}

      {c.activity || c.headToHead ? (
        <Section label="Estadísticas">
          <Card>
            {c.activity ? (
              <View style={{ flexDirection: "row" }}>
                <Stat label="Tu racha" {...c.activity.mine} />
                {c.activity.theirs ? <Stat label={`Racha de ${other}`} {...c.activity.theirs} divided /> : null}
              </View>
            ) : null}
            {c.headToHead ? (
              <View style={{ flexDirection: "row", borderTopWidth: c.activity ? 1 : 0, borderTopColor: colors.line }}>
                <Stat label="Le ganaste" value={c.headToHead.won} />
                <Stat label="Te ganó" value={c.headToHead.lost} divided />
              </View>
            ) : null}
          </Card>
          {c.activity ? (
            <Card style={{ gap: 20, padding: 16 }}>
              <Txt v="small" color="muted">12 semanas</Txt>
              <View style={{ gap: 8 }}>
                <Txt v="smallMedium">Tú</Txt>
                <ActivityHeatmap grid={c.activity.mineGrid} today={c.today} />
              </View>
              {c.activity.theirsGrid ? (
                <View style={{ gap: 8 }}>
                  <Txt v="smallMedium">{other}</Txt>
                  <ActivityHeatmap grid={c.activity.theirsGrid} today={c.today} />
                </View>
              ) : null}
            </Card>
          ) : null}
        </Section>
      ) : null}

      {c.fine > 0 ? (
        <Section label="Saldo del reto">
          <Row>
            <Figure label="Total adeudado" value={formatCLP(c.balance)} note={c.balanceCaption} />
            {rejected}
          </Row>
          <TextButton label="Ver deudas" onPress={() => open("/deudas")} />
        </Section>
      ) : (
        <Section label="Si no cumples">
          <Row>
            <Figure value={stakeLabel(c.fine, c.stakeNote)} note="Queda anotado en el historial. No entra en Deudas." />
            {rejected}
          </Row>
        </Section>
      )}

      {c.rejectedMine.length > 0 ? (
        <Section label="Tus fotos rechazadas">
          <ListCard>
            {c.rejectedMine.map((k) => (
              <View key={k.id} style={{ gap: 2, paddingHorizontal: 16, paddingVertical: 12 }}>
                <Txt v="bodyMedium">{k.reason}</Txt>
                <Txt v="small" color="muted">{`Foto de ${k.day} · no cuenta para el reto`}</Txt>
              </View>
            ))}
          </ListCard>
        </Section>
      ) : null}

      <Section label="Historial de fallas">
        {c.history.length === 0 ? (
          <Card pad><Txt color="muted">Aún no hay períodos cerrados.</Txt></Card>
        ) : (
          <ListCard>
            {c.history.map((h) => (
              <View key={h.start} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Txt v="bodyMedium">{h.label}</Txt>
                  <Txt v="small" color="muted">{h.summary}</Txt>
                </View>
                {h.debt ? (
                  <>
                    <Txt v="mono">{formatCLP(h.debt.amount)}</Txt>
                    <View style={{ alignSelf: "center" }}><Pill icon={h.debt.paid ? "check-circle" : "clock"}>{h.debt.paid ? "Pagada" : "Pendiente"}</Pill></View>
                  </>
                ) : null}
              </View>
            ))}
          </ListCard>
        )}
      </Section>

      <View style={{ gap: 8 }}>
        {c.canEdit ? <Button label="Editar reto" variant="secondary" onPress={() => open(`/retos/${c.id}/editar`)} /> : null}
        {c.active ? <CancelChallengeButton id={c.id} otherName={other} requestedByMe={c.cancelRequestedByMe} requestedByOther={c.cancelRequestedByOther} /> : null}
        {c.canDelete ? <DeleteChallengeButton id={c.id} otherName={other} leave /> : null}
      </View>
    </>
  );
}

/** The other player's proof photos: the ones that can still be rejected, or just the last one. */
function Photos({ c }: { c: Detail }) {
  const { colors } = useTheme();
  const now = new Date();
  return (
    <Section label={c.photosLabel} note={c.photosPending ? "Pendiente" : null}>
      {c.photos.length === 0 ? <Card pad><Txt color="muted">{`${c.other} aún no sube fotos en este reto.`}</Txt></Card> : null}
      {c.photos.map((k) => {
        const { rejectable, note } = photoWindow(k.createdAt, now);
        return (
          <View key={k.id} style={{ gap: 12 }}>
            <FeedItem entry={{ id: k.id, who: k.who, habit: k.when, icon: "target", when: "", photoUrl: k.url, note }} />
            {k.duplicate ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <PhosphorIcon name="warning" size={16} color={colors.alert} />
                <Txt v="small">Foto repetida</Txt>
              </View>
            ) : null}
            {rejectable ? <RejectPhotoButton checkinId={k.id} ownerName={c.other} rejectedCount={c.rejectedByMe} /> : null}
          </View>
        );
      })}
    </Section>
  );
}
