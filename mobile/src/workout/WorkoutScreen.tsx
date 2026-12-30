import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { useLocalSearchParams } from "expo-router";
import { localDate } from "@/domain/dates";
import type { LocalDate } from "@/domain/types";
import { logDateParam } from "@/lib/log-date";
import { useSyncExternalStore } from "react";
import { useSession } from "../auth/session";
import { useSaved } from "../data/use-saved";
import { useViewer } from "../data/viewer";
import { currentSnapshot } from "../hoy/rollover";
import { outboxVersion, subscribeHoy } from "../hoy/store";
import { checkinOn, rowOn, useUnread, withQueue } from "../logs/queued-day";
import { Button, EmptyState, Screen, Txt, useBack } from "../ui";
import { loadWorkoutDay, loadWorkoutKit, type WorkoutDay, type WorkoutKit } from "./data";
import { WorkoutLogger } from "./WorkoutLogger";

/** `/habitos/<id>/entrenamiento?fecha=`: the workout of one day. */
export function WorkoutScreen() {
  const { id, fecha } = useLocalSearchParams<{ id: string; fecha?: string }>();
  const me = useViewer();
  const userId = useSession().session?.user.id ?? "";
  const zone = me.data?.timezone ?? currentSnapshot(userId)?.timeZone;
  if (!zone) return <Screen title="Entrenamiento" back={`/habitos/${id}`} saved={me}>{null}</Screen>;
  return <Day id={id} date={logDateParam(fecha, localDate(new Date(), zone))} zone={zone} />;
}

/** Today's log for a day this phone never read. Undefined when the server already has a workout only known by its summary. */
function offlineWorkout(userId: string, habitId: string, date: LocalDate, kit: WorkoutKit | undefined): WorkoutDay | undefined {
  const found = rowOn(userId, habitId, date);
  if (!kit || found?.row.logType !== "workout" || found.snapshot.logs[habitId]?.some((l) => l.kind === "workout")) return undefined;
  return withQueue("workout", userId, habitId, date, {
    habitName: found.row.name,
    log: { ...kit, history: kit.history.filter((h) => h.date < date), checkinId: null, initial: null, initialVenue: "home", initialVerified: false, initialRoutineId: null },
  });
}

function Day({ id, date, zone }: { id: string; date: LocalDate; zone: string }) {
  const userId = useSession().session?.user.id ?? "";
  useSyncExternalStore(subscribeHoy, outboxVersion);
  const backHref = `/habitos/${id}`;
  const back = useBack(backHref);
  // the day is part of the key: yesterday's copy never receives today's sets
  const read = useSaved(["workout", id, date], async (client, u) => {
    const found = await loadWorkoutDay(client, u, id, date);
    return found && withQueue("workout", u, id, date, found);
  });
  const kit = useSaved(["log-kit", "workout"], loadWorkoutKit);
  const unread = useUnread(read);
  const day = { ...read, data: unread ? offlineWorkout(userId, id, date, kit.data) : read.data, savedAt: read.savedAt ?? kit.savedAt };
  const [y, m, d] = date.split("-").map(Number);
  const title = `Entrenamiento · ${format(new TZDate(y, m - 1, d, "UTC"), "EEE d MMM", { locale: es })}`;
  const log = day.data && checkinOn(userId, id, date, day.data.log.checkinId) ? day.data.log : undefined;
  return (
    <Screen title={title} back={backHref} saved={day}>
      {day.data === null ? <EmptyState title="Esta página no existe" body="El enlace está mal o la página se movió." /> : null}
      {day.data && !log ? (
        <EmptyState
          title="Ese día no tiene check-in"
          body="Los registros se guardan sobre un día cumplido."
          action={<Button label="Volver al hábito" variant="secondary" onPress={back} />}
        />
      ) : null}
      {day.data && log ? (
        <>
          <Txt color="muted">{day.data.habitName}</Txt>
          {/* a newer workout behind the saved copy starts the form over: saving would replace it */}
          <WorkoutLogger key={JSON.stringify(log.initial)} {...log} target={{ habitId: id, day: date, zone }} date={date} backHref={backHref} />
        </>
      ) : null}
    </Screen>
  );
}
