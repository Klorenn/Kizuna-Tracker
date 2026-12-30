import { useLocalSearchParams } from "expo-router";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { View } from "react-native";
import { MAX_CARDIO_PER_DAY, type CardioRowEntry } from "@/components/logs/cardio-fields";
import { dayHeading } from "@/domain/calendar";
import { localDate } from "@/domain/dates";
import { logDateParam } from "@/lib/log-date";
import { useSession } from "../auth/session";
import { useSaved, type Client } from "../data/use-saved";
import { currentSnapshot } from "../hoy/rollover";
import { outboxVersion, subscribeHoy } from "../hoy/store";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, EmptyState, FieldNote, Screen, Txt, useToast } from "../ui";
import { CardioEntryRow } from "./CardioEntryRow";
import { CardioSheet } from "./CardioSheet";
import { loadBookPicker, loadCardioDay, loadMediaPicker, loadReadingDay, loadTimeDay, loadWatchDay, type CardioDay, type DayLog, type ReadingDay, type TimeDay, type WatchDay } from "./data";
import { ConfirmInline } from "./parts";
import { checkinOn, offlineDay, useUnread, withQueue, type DayKind, type Picker } from "./queued-day";
import { ReadingForm } from "./ReadingSheet";
import { TimeForm } from "./TimeSheet";
import { QUEUED_COPY, useLogSave } from "./use-log-save";
import { WatchForm } from "./WatchSheet";

/** Frame of the log of one day (`?fecha=YYYY-MM-DD`, else today): habit and date under the title. */
function DayScreen<T extends DayLog>({ kind, title, load, children }: { kind: DayKind; title: string; load: (c: Client, u: string, id: string, fecha?: string) => Promise<T | null>; children: (day: T) => ReactNode }) {
  const { id, fecha } = useLocalSearchParams<{ id: string; fecha?: string }>();
  const userId = useSession().session?.user.id ?? "";
  // what waits on this phone shows here too
  useSyncExternalStore(subscribeHoy, outboxVersion);
  const zone = currentSnapshot(userId)?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const date = logDateParam(fecha, localDate(new Date(), zone));
  const read = useSaved(["registro", kind, id, date], async (c, u) => {
    const found = await load(c, u, id, date);
    return found && withQueue(kind, u, id, date, found);
  });
  const picker = useSaved<Picker>(["log-kit", kind], (c, u) => (kind === "lectura" ? loadBookPicker(c, u) : kind === "visto" ? loadMediaPicker(c, u) : Promise.resolve({})));
  const unread = useUnread(read);
  // it could not be read: today can still be written from what Hoy and the lists know
  const local = unread ? (offlineDay(kind, userId, id, date, picker.data) as unknown as T | undefined) : undefined;
  const known = read.data === undefined ? local : read.data;
  const day = known && { ...known, checkinId: checkinOn(userId, id, date, known.checkinId) };
  const saved = { ...read, data: day, savedAt: read.savedAt ?? picker.savedAt };
  return (
    <Screen title={title} back={`/habitos/${id}`} saved={saved}>
      {day === null ? <MissingPage /> : null}
      {day ? (
        <>
          <Txt v="small" color="muted">{`${day.name} · ${dayHeading(day.date, day.today)}`}</Txt>
          {children(day)}
        </>
      ) : null}
    </Screen>
  );
}

export function MissingPage() {
  const open = useOpen();
  return <EmptyState title="Esta página no existe" body="El enlace está mal o la página se movió." action={<Button small variant="ghost" label="Volver al inicio" onPress={() => open("/", "replace")} />} />;
}

const NoCheckin = () => (
  <Card>
    <EmptyState title="Ese día no tiene check-in" body="Los registros se guardan sobre un día cumplido." />
  </Card>
);

/** The habit has another log type: only what was logged before shows. */
function Tracked({ day, has, title, body, leftover, children }: { day: DayLog & { tracks: boolean }; has: boolean; title: string; body: string; leftover: string; children: (checkinId: string) => ReactNode }) {
  const open = useOpen();
  if (!day.tracks && !has)
    return (
      <Card>
        <EmptyState title={title} body={body} action={<Button small variant="secondary" label="Editar hábito" onPress={() => open(`/habitos/${day.habitId}/editar`)} />} />
      </Card>
    );
  if (!day.checkinId) return <NoCheckin />;
  return (
    <>
      {!day.tracks ? <Txt v="small" color="muted">{leftover}</Txt> : null}
      {children(day.checkinId)}
    </>
  );
}

const nothing = () => undefined;

export const TiempoScreen = () => (
  <DayScreen kind="tiempo" title="Tiempo" load={loadTimeDay}>
    {(day) => (!day.checkinId && day.date !== day.today ? <NoCheckin /> : <TimeEditor key={day.date} day={day} />)}
  </DayScreen>
);

/** With a check-in the form edits; today without one it adds (that creates the check-in). */
const targetOf = (day: DayLog) => ({ habitId: day.habitId, day: day.date, zone: day.zone });

function TimeEditor({ day }: { day: TimeDay }) {
  const { habitId, preset, checkinId, entry } = day;
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (entry) setAdding(false);
  }, [entry]);
  if (checkinId && !entry && !adding)
    return (
      <Card>
        <EmptyState title="Sin registro de tiempo" body="Este día está cumplido, pero no anotaste cuánto rato." action={<Button small variant="secondary" label="Añadir tiempo" onPress={() => setAdding(true)} />} />
      </Card>
    );
  return (
    <Card pad>
      {/* a new saved value restarts the form from it */}
      <TimeForm key={`${checkinId !== null}:${entry?.minutes}:${entry?.topic}`} target={targetOf(day)} mode={checkinId ? { kind: "edit", checkinId, entry } : { kind: "add", habitId }} preset={preset} onFinished={nothing} onSaved={toast} />
    </Card>
  );
}

export const LecturaScreen = () => (
  <DayScreen kind="lectura" title="Lectura" load={loadReadingDay}>
    {(day) => <ReadingEditor day={day} />}
  </DayScreen>
);

function ReadingEditor({ day }: { day: ReadingDay }) {
  const toast = useToast();
  const { entry } = day;
  return (
    <Tracked
      day={day}
      has={entry !== null}
      title="Este hábito no lleva lectura"
      body="Elige Lectura en Registro detallado para anotar libros y páginas."
      leftover="Este hábito ya no lleva lectura. Puedes borrar la que quedó de ese día."
    >
      {(checkinId) => (
        <Card pad>
          <ReadingForm target={targetOf(day)} key={`${entry ? `${entry.bookId}:${entry.fromPage}:${entry.toPage}` : "none"}`} mode={{ kind: "edit", checkinId, entry }} books={day.books} onFinished={nothing} onSaved={toast} />
        </Card>
      )}
    </Tracked>
  );
}

export const VistoScreen = () => (
  <DayScreen kind="visto" title="Series y películas" load={loadWatchDay}>
    {(day) => <WatchEditor day={day} />}
  </DayScreen>
);

function WatchEditor({ day }: { day: WatchDay }) {
  const toast = useToast();
  const open = useOpen();
  return (
    <Tracked
      day={day}
      has={day.entry !== null}
      title="Este hábito no lleva series ni películas"
      body="Elige Series y películas en Registro detallado para anotar lo que ves."
      leftover="Este hábito ya no lleva series ni películas. Puedes borrar el registro que quedó de ese día."
    >
      {(checkinId) => (
        <>
          <Card pad>
            <WatchForm target={targetOf(day)} key={JSON.stringify(day.entry)} mode={{ kind: "edit", checkinId, entry: day.entry }} media={day.media} onFinished={nothing} onSaved={toast} />
          </Card>
          <Button label="Ver mis títulos" variant="ghost" onPress={() => open("/series")} />
        </>
      )}
    </Tracked>
  );
}

export const DistanciaScreen = () => (
  <DayScreen kind="distancia" title="Distancia" load={loadCardioDay}>
    {(day) => (
      <Tracked
        day={day}
        has={day.entries.length > 0}
        title="Este hábito no lleva distancia"
        body="Elige Distancia en Registro detallado para anotar tus salidas."
        leftover="Este hábito ya no lleva distancia. Puedes borrar las salidas que quedaron de ese día."
      >
        {(checkinId) => <CardioEditor day={day} checkinId={checkinId} />}
      </Tracked>
    )}
  </DayScreen>
);

/** The outings of the day: edit in a sheet, delete after a question, "Salida" adds one. */
function CardioEditor({ day, checkinId }: { day: CardioDay; checkinId: string }) {
  const { entries } = day;
  const { colors } = useTheme();
  const toast = useToast();
  const remove = useLogSave(targetOf(day));
  const [sheet, setSheet] = useState<"add" | CardioRowEntry | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const full = entries.length >= MAX_CARDIO_PER_DAY;

  async function confirm(entry: CardioRowEntry) {
    await remove.run({ type: "cardio-clear", entryId: entry.id, was: entry }, { success: (queued) => toast(queued ? QUEUED_COPY : "Salida borrada") });
    setConfirming(null);
  }

  return (
    <Card pad>
      {entries.length === 0 ? <Txt v="small" color="muted">Aún no hay salidas este día.</Txt> : null}
      <View>
        {entries.map((e, i) => (
          <View key={e.id} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: colors.line, paddingVertical: confirming === e.id ? 8 : 0 }}>
            {confirming === e.id ? (
              <ConfirmInline text="Se borrará esta salida. Tu check-in no cambia." pending={remove.pending} onCancel={() => setConfirming(null)} onConfirm={() => void confirm(e)} />
            ) : (
              <CardioEntryRow entry={e} disabled={remove.pending} onEdit={() => setSheet(e)} onDelete={() => setConfirming(e.id)} />
            )}
          </View>
        ))}
      </View>
      <FieldNote error={remove.error} />
      <Button label="Salida" icon="plus" variant="secondary" disabled={full} onPress={() => setSheet("add")} />
      {full ? <Txt v="small" color="muted">Puedes registrar hasta 10 salidas por día.</Txt> : null}
      {sheet ? (
        <CardioSheet
          open
          onClose={() => setSheet(null)}
          target={targetOf(day)}
          mode={sheet === "add" ? { kind: "add", checkinId } : { kind: "edit", entryId: sheet.id, entry: sheet }}
          defaultKind={entries.at(-1)?.kind ?? "run"}
          onSaved={toast}
        />
      ) : null}
    </Card>
  );
}
