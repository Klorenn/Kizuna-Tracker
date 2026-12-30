import { useLocalSearchParams } from "expo-router";
import { colorOf, compactNumber, monthName } from "@/app/(app)/resumen/logs-view-data";
import { withSearch } from "@/domain/calendar";
import {
  DAY_TYPE_LABEL,
  MUSCLE_GROUPS,
  formatKg,
  formatSignedKg,
  groupDeltaCopy,
  groupDeltaSeries,
  groupDeltas,
  gymVisits,
  lastMonths,
  visitSeries,
  volumeSeries,
  type MuscleGroup,
} from "@/domain/logs";
import { loadVisitDates, loadWorkoutData } from "@/lib/logs-data";
import type { Client } from "../data/use-saved";
import { ComparisonBars } from "../charts";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Card, EmptyState, ListCard, ListRow, Screen, SectionHeader, Txt } from "../ui";
import { Blocks, Missing, useLogs, type LogsView } from "./logs";
import { SideNote, Stat, StatRow } from "./parts";

/** Sets and visits; both gym screens share this one copy. */
export async function readGym(client: Client, userId: string, from: string) {
  const [{ exercises, sets }, visits] = await Promise.all([loadWorkoutData(client as never, userId, from), loadVisitDates(client as never, userId, from)]);
  return { exercises, sets, visits };
}
type Data = Awaited<ReturnType<typeof readGym>>;

export function GimnasioScreen() {
  const { saved, view } = useLogs<Data>("gimnasio", readGym);
  return (
    <Screen title="Gimnasio" back="/resumen" saved={saved}>
      {view ? <Gym v={view} /> : null}
    </Screen>
  );
}

function Gym({ v }: { v: LogsView<Data> }) {
  const open = useOpen();
  const { exercises } = v.data;
  const sets = v.within(v.data.sets);
  const visits = v.data.visits.filter((d) => d >= v.from);
  const color = colorOf(v.workoutHabit);
  const months = lastMonths(v.month, v.range);
  const volume = volumeSeries(sets, exercises, months);
  const groups = groupDeltas(sets, exercises, v.month);
  return (
    <Blocks>
      {v.stepper}
      <Card pad>
        <StatRow>
          <Stat label="Visitas" value={gymVisits(visits, v.month)} caption={`${v.prevName}: ${gymVisits(visits, v.prevMonth)}`} />
          <Stat label="Volumen" value={formatKg(volume[volume.length - 1]?.kg ?? 0)} caption={`${v.prevName}: ${formatKg(volumeSeries(sets, exercises, [v.prevMonth])[0].kg)}`} />
        </StatRow>
      </Card>
      {v.toggle}
      <SectionHeader label="Visitas por mes" />
      <Card pad>
        <ComparisonBars data={visitSeries(visits, months).map((x) => ({ month: x.month, value: x.count }))} color={color} format={compactNumber} label="Visitas por mes" current={v.month} />
      </Card>
      <SideNote label="Volumen por mes" note="kg" />
      <Card pad>
        <ComparisonBars data={volume.map((x) => ({ month: x.month, value: x.kg }))} color={color} format={compactNumber} label="Volumen por mes en kg" current={v.month} />
      </Card>
      <SideNote label="Por grupo" note={`vs. ${v.prevName}`} />
      {groups.length > 0 ? (
        <ListCard>
          {groups.map((g) => (
            <ListRow
              key={g.group}
              onPress={() => open(withSearch(`/resumen/gimnasio/${g.group}`, { mes: v.month === v.current ? undefined : v.month }))}
              label={DAY_TYPE_LABEL[g.group]}
              hint={`Volumen ${formatKg(g.volumeKg)}`}
              value={g.deltaKg === null ? "Sin comparación" : formatSignedKg(g.deltaKg)}
              mono={g.deltaKg !== null}
              chevron
            />
          ))}
        </ListCard>
      ) : (
        <Card>
          <EmptyState title="Todavía no hay entrenamientos este mes." body="Cuando registres tus series, verás aquí cómo avanzas." />
        </Card>
      )}
    </Blocks>
  );
}

const isGroup = (g: string): g is MuscleGroup => (MUSCLE_GROUPS as readonly string[]).includes(g);

export function GrupoScreen() {
  const { grupo } = useLocalSearchParams<{ grupo: string }>();
  const { saved, view } = useLogs<Data>("gimnasio", readGym);
  const known = isGroup(grupo);
  return (
    <Screen title={known ? DAY_TYPE_LABEL[grupo] : "Gimnasio"} back="/resumen/gimnasio" saved={saved}>
      {view ? known ? <Group v={view} grupo={grupo} /> : <Missing /> : null}
    </Screen>
  );
}

function Group({ v, grupo }: { v: LogsView<Data>; grupo: MuscleGroup }) {
  const open = useOpen();
  const { habitColor } = useTheme();
  const { exercises } = v.data;
  const sets = v.within(v.data.sets);
  const color = colorOf(v.workoutHabit);
  const months = lastMonths(v.month, v.range);
  const group = groupDeltas(sets, exercises, v.month).find((g) => g.group === grupo) ?? null;
  const label = DAY_TYPE_LABEL[grupo];
  return (
    <Blocks>
      {v.stepper}
      {group ? (
        <>
          <Card pad bar={habitColor(color)} style={{ gap: 4, paddingLeft: 19 }}>
            <Txt v="subtitle">{groupDeltaCopy(grupo, group.deltaKg, monthName(v.prevMonth).toLowerCase())}</Txt>
            <Txt v="small" color="muted">
              {"Volumen "}
              <Txt v="mono" color="muted" style={{ fontSize: 13 }}>{formatKg(group.volumeKg)}</Txt>
            </Txt>
          </Card>
          <SideNote label="Ejercicios" note={`${v.prevName} → ahora`} />
          <ListCard>
            {group.exercises.map((e) => (
              <ListRow
                key={e.exerciseId}
                onPress={() => open(`/resumen/ejercicio/${e.exerciseId}`)}
                label={e.name}
                hint={<Txt v="mono" color="muted" style={{ fontSize: 13 }}>{`${e.previousKg === null ? "" : `${formatKg(e.previousKg)} → `}${formatKg(e.currentKg)}`}</Txt>}
                value={e.deltaKg === null ? "Nuevo" : formatSignedKg(e.deltaKg)}
                mono={e.deltaKg !== null}
                chevron
              />
            ))}
          </ListCard>
        </>
      ) : (
        <Card>
          <EmptyState title={`Sin ejercicios de ${label.toLowerCase()} este mes.`} body="Elige otro mes o registra un entrenamiento." />
        </Card>
      )}
      {v.toggle}
      <SideNote label="Cambio por mes" note="kg" />
      <Card pad>
        <ComparisonBars data={groupDeltaSeries(sets, exercises, grupo, months).map((d) => ({ month: d.month, value: d.deltaKg }))} color={color} format={compactNumber} signed label={`Cambio de kg en ${label.toLowerCase()} por mes`} current={v.month} />
      </Card>
      <SideNote label="Volumen por mes" note="kg" />
      <Card pad>
        <ComparisonBars data={volumeSeries(sets, exercises, months, grupo).map((d) => ({ month: d.month, value: d.kg }))} color={color} format={compactNumber} label={`Volumen de ${label.toLowerCase()} por mes en kg`} current={v.month} />
      </Card>
    </Blocks>
  );
}
