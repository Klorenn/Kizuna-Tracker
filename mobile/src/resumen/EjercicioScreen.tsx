import { useLocalSearchParams } from "expo-router";
import { colorOf, loadLogHabits, logsBase } from "@/app/(app)/resumen/logs-view-data";
import { dayLabel } from "@/domain/calendar";
import { localDate } from "@/domain/dates";
import { MUSCLE_GROUPS, exerciseProgress, formatKg } from "@/domain/logs";
import { lastSessionSets } from "@/lib/exercise-last";
import { loadWorkoutData, logWindowStart } from "@/lib/logs-data";
import { read } from "@/lib/read";
import { ProgressLine } from "../charts";
import { useSaved, type Client } from "../data/use-saved";
import { loadMe } from "../data/viewer";
import { Card, EmptyState, Screen, SectionHeader, Txt } from "../ui";
import { Blocks, Missing, UUID } from "./logs";
import { SideNote, Stat, StatRow } from "./parts";

/** One exercise of the catalog or the person's own, with its sets of the last 12 months; null when there is no such exercise. */
export async function loadExercise(client: Client, userId: string, id: string) {
  if (!UUID.test(id)) return { exercise: null };
  const [me, habits, res] = await Promise.all([
    loadMe(client, userId),
    loadLogHabits(client as never, userId),
    client.from("exercises").select("id,name,muscle_group,user_id").eq("id", id).maybeSingle(),
  ]);
  const row = read(res);
  if (!row || (row.user_id !== null && row.user_id !== userId)) return { exercise: null };
  const today = localDate(new Date(), me.timezone);
  const { sets } = await loadWorkoutData(client as never, userId, logWindowStart(today), { exercises: false });
  return { exercise: { name: row.name, group: row.muscle_group }, color: colorOf(logsBase(habits, today).workoutHabit), sets: sets.filter((s) => s.exerciseId === id) };
}
type Data = Awaited<ReturnType<typeof loadExercise>>;

export function EjercicioScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const saved = useSaved(["resumen", "ejercicio", id], (c, u) => loadExercise(c, u, id));
  const x = saved.data?.exercise;
  const group = x && (MUSCLE_GROUPS as readonly string[]).includes(x.group) ? x.group : null;
  return (
    <Screen title={x?.name ?? "Ejercicio"} back={group ? `/resumen/gimnasio/${group}` : "/resumen/gimnasio"} saved={saved}>
      {saved.data ? saved.data.exercise ? <Content id={id} data={saved.data} /> : <Missing /> : null}
    </Screen>
  );
}

function Content({ id, data }: { id: string; data: Extract<Data, { sets: unknown }> }) {
  const progress = exerciseProgress(data.sets, id);
  const last = progress[progress.length - 1];
  if (!last)
    return (
      <Card>
        <EmptyState title="Todavía no hay series de este ejercicio." body="Cuando lo registres, verás aquí tu progreso." />
      </Card>
    );
  const best = progress.reduce((b, p) => (p.bestKg > b.bestKg ? p : b));
  return (
    <Blocks>
      <Card pad>
        <StatRow>
          <Stat label="Mejor marca" value={formatKg(best.bestKg)} caption={dayLabel(best.date)} />
          <Stat label="Última sesión" value={formatKg(last.bestKg)} caption={dayLabel(last.date)} />
        </StatRow>
      </Card>
      <SideNote label="Mejor peso por sesión" note="12 meses" />
      <Card pad>
        <ProgressLine data={progress} color={data.color} label={`Mejor peso por sesión de ${data.exercise.name}`} />
      </Card>
      <SectionHeader label="Series de la última sesión" />
      <Card pad>
        <Txt v="mono" style={{ fontSize: 15, lineHeight: 22 }}>{lastSessionSets(data.sets, id, last.date).map((s) => `${s.reps} × ${formatKg(s.kg)}`).join(" · ")}</Txt>
      </Card>
    </Blocks>
  );
}
