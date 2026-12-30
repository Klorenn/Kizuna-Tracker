import { useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { STEPPER_MONTHS, dataFrom, loadLogHabits, logsBase, monthName, parseRange, resolveMonth, type LogHabitRow, type LogsBase } from "@/app/(app)/resumen/logs-view-data";
import { monthOf, shiftMonth, type MonthKey } from "@/domain/calendar";
import { localDate } from "@/domain/dates";
import type { LocalDate } from "@/domain/types";
import { useSaved, type Client, type Saved } from "../data/use-saved";
import { loadMe } from "../data/viewer";
import { useOpen } from "../nav/open-path";
import { Card, EmptyState, ListCard, Segmented, TextButton, Txt } from "../ui";
import { MonthStepper } from "./MonthStepper";

// Shared by the REGISTROS detail views (lectura, gimnasio, tiempo, series, distancia, cantidad).

type Read<T> = (client: Client, userId: string, from: LocalDate) => Promise<T>;
export type LogsCopy<T> = { timezone: string; habits: LogHabitRow[]; data: T };

/**
 * Everything a detail view can show: the habits with a log and `read` from the oldest day the stepper and the 12-month
 * comparison reach. One copy on the phone, so changing month or range is instant and works without network.
 */
export async function loadLogs<T>(client: Client, userId: string, read: Read<T>): Promise<LogsCopy<T>> {
  const [me, habits] = await Promise.all([loadMe(client, userId), loadLogHabits(client as never, userId)]);
  const oldest = shiftMonth(monthOf(localDate(new Date(), me.timezone)), -STEPPER_MONTHS);
  return { timezone: me.timezone, habits, data: await read(client, userId, dataFrom(oldest, 12)) };
}

export type LogsView<T> = LogsBase & {
  data: T;
  month: MonthKey;
  prevMonth: MonthKey;
  /** "Octubre", the month before the one shown */
  prevName: string;
  range: 6 | 12;
  /** Only what the web reads for this month and range: the copy goes further back. */
  within: <R extends { date: LocalDate }>(rows: R[]) => R[];
  from: LocalDate;
  stepper: ReactNode;
  toggle: ReactNode;
};

/** The copy of a detail view with its month and range (the web's `?mes=` and `?rango=`); `view` is null until there is data. */
export function useLogs<T>(kind: string, read: Read<T>): { saved: Saved<LogsCopy<T>>; view: LogsView<T> | null } {
  const params = useLocalSearchParams<{ mes?: string; rango?: string }>();
  const [mes, setMes] = useState(params.mes);
  const [range, setRange] = useState(() => parseRange(params.rango));
  const saved = useSaved(["resumen", "registros", kind], (client, userId) => loadLogs(client, userId, read));
  if (!saved.data) return { saved, view: null };
  const { timezone, habits, data } = saved.data;
  const base = logsBase(habits, localDate(new Date(), timezone));
  const month = resolveMonth(mes, base.current);
  const from = dataFrom(month, range);
  const prevMonth = shiftMonth(month, -1);
  const view: LogsView<T> = {
    ...base,
    data,
    month,
    prevMonth,
    prevName: monthName(prevMonth),
    range,
    from,
    within: (rows) => rows.filter((r) => r.date >= from),
    stepper: (
      <MonthStepper
        month={month}
        onPrev={month > shiftMonth(base.current, -STEPPER_MONTHS) ? () => setMes(prevMonth) : null}
        onNext={month < base.current ? () => setMes(shiftMonth(month, 1)) : null}
      />
    ),
    toggle: (
      <Segmented
        label="Meses a comparar"
        options={[{ value: "6", label: "6 meses" }, { value: "12", label: "12 meses" }]}
        value={range === 12 ? "12" : "6"}
        onChange={(v) => setRange(v === "12" ? 12 : 6)}
      />
    ),
  };
  return { saved, view };
}

/** The blocks of a detail view, 16 px apart as on the web. */
export const Blocks = ({ children }: { children: ReactNode }) => <View style={{ gap: 16 }}>{children}</View>;

/** The month's entries, or the empty state with the way to the habit. */
export function EntryRows({ rows, title, body, habitId }: { rows: ReactNode[]; title: string; body: string; habitId?: string }) {
  const open = useOpen();
  if (rows.length > 0) return <ListCard>{rows}</ListCard>;
  return (
    <Card>
      <EmptyState title={title} body={body} action={habitId ? <TextButton label="Ir al hábito" onPress={() => open(`/habitos/${habitId}`)} /> : undefined} />
    </Card>
  );
}

/** One entry: what and when at the left, `right` at the end. */
export function EntryRow({ title, sub, right, oneLine }: { title: string; sub?: string; right?: ReactNode; oneLine?: boolean }) {
  return (
    <View style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt numberOfLines={oneLine ? 1 : undefined}>{title}</Txt>
        {sub ? <Txt v="small" color="muted">{sub}</Txt> : null}
      </View>
      {right}
    </View>
  );
}

/** A mono 13 figure at the end of a row. */
export const Figure = ({ children, muted }: { children: ReactNode; muted?: boolean }) => (
  <Txt v="mono" color={muted ? "muted" : "ink"} style={{ fontSize: 13, textAlign: "right" }}>{children}</Txt>
);

/** A path to something that is not there (or is someone else's): the web's not-found page. */
export function Missing() {
  const open = useOpen();
  return <EmptyState title="Esta página no existe" body="El enlace está mal o la página se movió." action={<TextButton label="Volver al inicio" onPress={() => open("/", "replace")} />} />;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
