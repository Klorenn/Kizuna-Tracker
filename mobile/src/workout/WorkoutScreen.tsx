import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { useLocalSearchParams } from "expo-router";
import { localDate } from "@/domain/dates";
import type { LocalDate } from "@/domain/types";
import { logDateParam } from "@/lib/log-date";
import { useSaved } from "../data/use-saved";
import { useViewer } from "../data/viewer";
import { Button, EmptyState, Screen, Txt, useBack } from "../ui";
import { loadWorkoutDay } from "./data";
import { WorkoutLogger } from "./WorkoutLogger";

/** `/habitos/<id>/entrenamiento?fecha=`: the workout of one day. */
export function WorkoutScreen() {
  const { id, fecha } = useLocalSearchParams<{ id: string; fecha?: string }>();
  const me = useViewer();
  if (!me.data) return <Screen title="Entrenamiento" back={`/habitos/${id}`} saved={me}>{null}</Screen>;
  return <Day id={id} date={logDateParam(fecha, localDate(new Date(), me.data.timezone))} />;
}

function Day({ id, date }: { id: string; date: LocalDate }) {
  const backHref = `/habitos/${id}`;
  const back = useBack(backHref);
  // the day is part of the key: yesterday's copy never receives today's sets
  const day = useSaved(["workout", id, date], (client, userId) => loadWorkoutDay(client, userId, id, date));
  const [y, m, d] = date.split("-").map(Number);
  const title = `Entrenamiento · ${format(new TZDate(y, m - 1, d, "UTC"), "EEE d MMM", { locale: es })}`;
  const log = day.data?.log;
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
          <WorkoutLogger key={`${log.checkinId}${JSON.stringify(log.initial)}`} {...log} date={date} backHref={backHref} />
        </>
      ) : null}
    </Screen>
  );
}
