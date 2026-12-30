import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { boardMarks, bondLines, dayText, outingLine, ownOutings, photoIds, placeCards, placeLabels, rangeText } from "@/components/map/map-view";
import { localDate } from "@/domain/dates";
import { canMarkWent, mapScreen, monthIndexLabel, monthLabel, planLine, upcomingMonthStarts } from "@/domain/outings";
import type { OutingInviteView, OutingView } from "@/lib/outings-data";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { Cat } from "../components/Cat";
import { useSaved } from "../data/use-saved";
import { useViewer } from "../data/viewer";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, CheckBox, EmptyState, FieldNote, ListCard, ListRow, ListSection, Screen, Sheet, TextButton, Txt } from "../ui";
import { photoUrls } from "./api";
import { loadInvite, loadMapa, loadMonths, loadTrips, type Friend, type MapData } from "./load";
import { LoadFailed } from "./LoadFailed";
import { OutingForm } from "./OutingForm";
import { OutingMap } from "./OutingMap";
import { PlaceSheet } from "./PlaceSheet";
import { CreateTrip } from "./trips";

/** The signed photo URLs last five minutes; older than this they are asked again before a place opens. */
const PHOTOS_MS = 4 * 60_000;

export function MapaScreen() {
  const params = useLocalSearchParams<{ salida?: string | string[] }>();
  const salida = (Array.isArray(params.salida) ? params.salida[0] : params.salida) ?? "";
  const viewer = useViewer();
  const mapa = useSaved(["mapa"], loadMapa);
  const invite = useSaved(["mapa", "invitacion", salida], async (client) => (salida ? loadInvite(client, salida) : null));
  const client = useQueryClient();
  const refreshAll = () => client.refetchQueries({ predicate: (q) => q.queryKey[1] === "mapa", type: "active" });
  // a push about an outing can arrive over a copy that does not have it yet
  const { refresh } = mapa;
  const asked = useRef("");
  useEffect(() => {
    if (!salida || asked.current === salida) return;
    asked.current = salida;
    void refresh();
  }, [salida, refresh]);
  return (
    <Screen title="Mapa" back="/perfil" saved={[{ ...mapa, refresh: refreshAll }, viewer]}>
      {invite.data ? <InviteAnswer key={invite.data.inviteId} invite={invite.data} /> : null}
      {mapa.data && viewer.data ? (
        // an invitation still to answer shows above; any other outing of a push opens its place
        <Mapa data={mapa.data} today={localDate(new Date(), viewer.data.timezone)} openId={invite.data === undefined && !invite.failed ? "" : invite.data?.status === "pending" ? "" : salida} />
      ) : null}
    </Screen>
  );
}

function Mapa({ data: { month, map, friends }, today, openId }: { data: MapData; today: string; openId: string }) {
  const { colors, radius } = useTheme();
  const open = useOpen();
  const trips = useSaved(["mapa", "viajes"], loadTrips);
  const months = useSaved(["mapa", "meses"], loadMonths);
  const ids = useMemo(() => photoIds(month, map), [month, map]);
  const photos = useSaved(["mapa", "fotos"], () => photoUrls(ids));
  const idKey = ids.join();
  const signed = useRef(idKey);
  const refreshPhotos = photos.refresh;
  useEffect(() => {
    if (signed.current === idKey) return;
    signed.current = idKey;
    void refreshPhotos();
  }, [idKey, refreshPhotos]);
  const [id, setId] = useState<string | null>(null);
  const cards = placeCards(month, map, today, (i) => photos.data?.[i] ?? null);

  const pick = (next: string) => {
    if (Date.now() - (photos.savedAt ?? 0) > PHOTOS_MS) void photos.refresh();
    setId(next);
  };
  const opened = useRef("");
  const ready = openId !== "" && Boolean(cards[openId]);
  useEffect(() => {
    if (!ready || opened.current === openId) return;
    opened.current = openId;
    setId(openId);
  }, [ready, openId]);

  const screen = mapScreen({ monthOk: true, mapOk: true, completed: month.completed, outingCount: month.outings.length, pinCount: map.pins.length });
  if (screen.kind === "error") return null;
  const marks = boardMarks(month, map);
  const labels = placeLabels(map.pins);
  const board = (
    <View style={{ height: 420, overflow: "hidden", borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line }}>
      <OutingMap pins={marks} zones={[]} onPick={pick} />
    </View>
  );
  const add = (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
      <OutingForm month={month.monthStart} today={today} allowedMonths={upcomingMonthStarts(today)} company={{ friends }} />
      <OutingForm month={month.monthStart} today={today} title="Ya estuve" memory />
    </View>
  );
  const floor = (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
      <Txt>{monthLabel(month.monthStart)}</Txt>
      <Txt v="mono">{screen.floorLabel}</Txt>
    </View>
  );
  const lost = (part: { data: unknown; failed: boolean; refresh: () => Promise<void> }) => (part.data === undefined && part.failed ? <LoadFailed onRetry={() => void part.refresh()} /> : null);

  if (screen.kind === "empty" && marks.length === 0)
    return (
      <>
        {floor}
        {board}
        {lost(months) ?? lost(trips)}
        <EmptyState
          mark={<Cat asset="plan" accent={colors.cat} size={168} />}
          title="Todavía no marcas un lugar"
          body="Busca un lugar y elige los días. Con una salida el mes queda cumplido."
          action={add}
        />
      </>
    );
  return (
    <>
      {floor}
      {board}
      {labels.length > 0 || marks.some((m) => m.visited) ? (
        <View>
          {marks.some((m) => m.visited) ? <Txt v="small" color="muted">El punto marca el lugar que visitaste.</Txt> : null}
          {labels.map((l) => <TextButton key={l.id} label={l.label} color="muted" onPress={() => pick(l.id)} />)}
          {bondLines(map.pins).map((line) => <Txt key={line} v="small" color="muted">{line}</Txt>)}
        </View>
      ) : null}
      <ListCard>
        {month.outings.length === 0 ? (
          <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
            <Txt color="muted">Este mes todavía no tiene una salida.</Txt>
          </View>
        ) : (
          month.outings.map((o) => <OutingRow key={o.id} outing={o} canMark={o.status === "planned" && canMarkWent(today, o.startsOn, month.monthStart)} friends={friends} onOpen={() => pick(o.id)} />)
        )}
      </ListCard>
      {map.upcoming.length > 0 ? (
        <ListSection label="Planes">
          {map.upcoming.map((plan) => (
            <ListRow
              key={plan.id}
              icon={<CheckBox checked={false} />}
              label={planLine(plan.placeName, plan.guestName)}
              hint={`${monthLabel(plan.monthStart)} · ${rangeText(plan.startsOn, plan.endsOn)}`}
              onPress={() => pick(plan.id)}
            />
          ))}
        </ListSection>
      ) : null}
      {months.data?.length ? (
        <ListSection label="Meses">
          {months.data.map((m) => <ListRow key={m.monthStart} label={monthIndexLabel(m.monthStart, m.completed)} />)}
        </ListSection>
      ) : lost(months)}
      {trips.data?.length ? (
        <ListSection label="Viajes">
          {trips.data.map((t) => <ListRow key={t.id} label={t.name} chevron onPress={() => open(`/mapa/viajes/${t.id}`)} />)}
        </ListSection>
      ) : lost(trips)}
      <CreateTrip outings={ownOutings(month, map)} />
      {add}
      <PlaceSheet card={id ? (cards[id] ?? null) : null} onClose={() => setId(null)} />
    </>
  );
}

function OutingRow({ outing: o, canMark, friends, onOpen }: { outing: OutingView; canMark: boolean; friends: Friend[]; onOpen: () => void }) {
  const { run, pending, error } = useAction();
  const went = o.status === "went";
  return (
    <View style={{ gap: 4, paddingRight: 16, paddingVertical: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Pressable
          accessibilityRole={canMark ? "button" : undefined}
          accessible={canMark}
          accessibilityLabel={canMark ? `Marcar ${o.placeName}` : undefined}
          disabled={!canMark || pending}
          onPress={() => void run(() => actions.mapa.markOutingWent(o.id))}
          style={{ width: 54, minHeight: 44, alignItems: "center", justifyContent: "center", opacity: pending ? 0.5 : 1 }}
        >
          <CheckBox checked={went} />
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onOpen} style={({ pressed }) => ({ flex: 1, minHeight: 44, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
          <Txt>{outingLine(o)}</Txt>
          <Txt v="small" color="muted">{rangeText(o.startsOn, o.endsOn)}</Txt>
        </Pressable>
      </View>
      <View style={{ paddingLeft: 54 }}>
        <Txt v="small">{went ? "Fui" : "Planeado"}</Txt>
        {o.inviteStatus === "pending" ? <Txt v="small" color="muted">Invitación pendiente</Txt> : null}
        {!went && !canMark ? <Txt v="small" color="muted">{`Puedes marcar Fui desde el ${dayText(o.startsOn)}.`}</Txt> : null}
        {o.isOwner && !went && o.inviteStatus === null ? <InviteCompanion outingId={o.id} friends={friends} /> : null}
        {o.isOwner && went ? <TextButton label="Repetir el mes que viene" color="ink" disabled={pending} onPress={() => void run(() => actions.mapa.repeatOuting(o.id))} /> : null}
        <FieldNote error={error} />
      </View>
    </View>
  );
}

function InviteCompanion({ outingId, friends }: { outingId: string; friends: Friend[] }) {
  const open = useOpen();
  const [shown, setShown] = useState(false);
  const { run, pending, error } = useAction();
  const close = () => setShown(false);
  return (
    <>
      <TextButton label="Invitar" color="ink" onPress={() => setShown(true)} />
      <Sheet open={shown} title="Invitar" onClose={close}>
        {friends.length === 0 ? <TextButton label="Todavía no tienes amigos para invitar." onPress={() => { close(); open("/amigos"); }} /> : null}
        <View>
          {friends.map((f) => <TextButton key={f.id} label={f.name} color="ink" disabled={pending} onPress={() => void run(() => actions.mapa.inviteCompanion(outingId, f.id), { success: close })} />)}
        </View>
        <FieldNote error={error} />
      </Sheet>
    </>
  );
}

function InviteAnswer({ invite }: { invite: OutingInviteView }) {
  const { run, pending, error } = useAction();
  const answer = (accept: boolean) => void run(() => actions.mapa.respondInvite(invite.inviteId, accept));
  return (
    <Card pad>
      <View>
        <Txt>{invite.placeName}</Txt>
        <Txt v="small" color="muted">{rangeText(invite.startsOn, invite.endsOn)}</Txt>
      </View>
      {invite.status === "pending" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Button small label="Aceptar" pending={pending} onPress={() => answer(true)} />
          <TextButton label="Rechazar" color="ink" disabled={pending} onPress={() => answer(false)} />
        </View>
      ) : null}
      <FieldNote error={error} />
    </Card>
  );
}
