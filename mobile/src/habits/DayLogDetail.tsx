import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { formatKg1 } from "@/domain/body";
import { CARDIO_KIND_LABEL, cardioSummary } from "@/domain/cardio";
import { bookProgress, formatKg, logSubtitle, type LogType } from "@/domain/logs";
import { formatAmount, progressLabel } from "@/domain/quantity";
import type { LocalDate } from "@/domain/types";
import { logEntryHref, timeLine, watchLine } from "@/lib/log-text";
import type { DayLog } from "@/lib/logs-data";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { ProgressBar, Txt } from "../ui";

function Line({ icon, children }: { icon: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <PhosphorIcon name={icon} size={16} color={colors.ink} />
      <Txt v="small" style={{ flexShrink: 1 }}>{children}</Txt>
    </View>
  );
}

/** What was logged that day, by kind. */
function Detail({ log, againstGoal, color }: { log: DayLog; againstGoal: boolean; color?: string }) {
  const { colors } = useTheme();
  switch (log.kind) {
    case "reading": {
      // same format as Progreso and /libros: "página 40 de 412 · 10 %"
      const progress = log.totalPages ? bookProgress(log.toPage, log.totalPages) : null;
      return (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ flexShrink: 1 }}><Line icon="book-open">{log.bookTitle}</Line></View>
            {log.finishedBook ? <Txt v="label" style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden", backgroundColor: colors.accentSoft }}>Terminado</Txt> : null}
          </View>
          <Txt v="monoSmall" color="muted">{`${log.fromPage} → ${log.toPage} · ${log.pages} ${log.pages === 1 ? "página" : "páginas"}`}</Txt>
          {progress ? <Txt v="monoSmall" color="muted">{progress}</Txt> : null}
        </>
      );
    }
    case "time":
      return <Line icon="timer">{timeLine(log)}</Line>;
    case "watch":
      return <Line icon="television">{watchLine(log)}</Line>;
    case "quantity":
      return (
        <>
          <Line icon="drop">{againstGoal ? progressLabel(log.total, log.config) : formatAmount(log.total, log.config)}</Line>
          {againstGoal ? <ProgressBar value={log.target > 0 ? (log.total / log.target) * 100 : 0} color={color} label="Avance del día" /> : null}
          <View accessibilityLabel="Sumas del día" style={{ gap: 2 }}>
            {log.entries.map((e, i) => (
              <View key={`${e.time}-${i}`} style={{ flexDirection: "row", gap: 8 }}>
                <Txt v="monoSmall" color="muted" accessibilityLabel={`a las ${e.time}`} style={{ width: 48 }}>{e.time}</Txt>
                <Txt v="monoSmall">{`+ ${formatAmount(e.amount, log.config)}`}</Txt>
              </View>
            ))}
          </View>
        </>
      );
    case "cardio":
      return <>{log.entries.map((e) => <Line key={e.id} icon="person-simple-run">{`${CARDIO_KIND_LABEL[e.kind]} · ${cardioSummary([e])}`}</Line>)}</>;
    case "workout":
      return (
        <>
          <Txt v="small">{logSubtitle({ kind: "workout", dayTypes: log.dayTypes, exerciseCount: 0 })}</Txt>
          {log.routineName ? <Txt v="small" color="muted">Rutina: {log.routineName}</Txt> : null}
          {log.exercises.map((e, i) => (
            <View key={`${e.name}-${i}`}>
              <Txt v="small">{e.name}</Txt>
              <Txt v="monoSmall" color="muted">{e.sets.map((s) => `${s.reps} × ${formatKg(s.kg)}`).join(" · ")}</Txt>
            </View>
          ))}
          {log.volumeKg > 0 ? <Txt v="small" color="muted">Volumen {formatKg(log.volumeKg)}</Txt> : null}
        </>
      );
  }
}

/** The log of one day under its habit in the day sheet, and the link that adds or edits it (`onOpen` gets the path). */
export function DayLogDetail({ log, habitId, logType, date, isToday = false, hasCheckin = false, color, onOpen }: {
  log: DayLog | null; habitId: string; logType: Exclude<LogType, "none">; date: LocalDate;
  /** quantity sums are only edited from Hoy: on today the sheet points there */
  isToday?: boolean;
  /** the goal of that day was met */
  hasCheckin?: boolean;
  color?: string;
  onOpen: (path: string) => void;
}) {
  const { colors } = useTheme();
  const link =
    logType === "quantity"
      ? isToday ? { path: "/", label: "Editar en Hoy", icon: "pencil-simple" } : null
      : { path: logEntryHref(habitId, logType, date), label: log ? "Editar" : logType === "workout" ? "Registrar entrenamiento" : "Añadir registro", icon: log ? "pencil-simple" : "plus" };
  return (
    <View style={{ gap: 4 }}>
      {/* the goal is today's: a past day already done shows only what was added up */}
      {log ? <Detail log={log} againstGoal={isToday || !hasCheckin} color={color} /> : null}
      {link ? (
        <Pressable accessibilityRole="button" accessibilityLabel={link.label} onPress={() => onOpen(link.path)} style={({ pressed }) => ({ minHeight: 44, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, opacity: pressed ? 0.6 : 1 })}>
          <PhosphorIcon name={link.icon} size={16} color={colors.accent} />
          <Txt v="smallMedium" color="accent">{link.label}</Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The day's weigh-in, private: only on the owner's own calendar. */
export function WeightRow({ kg }: { kg: number }) {
  const { colors, radius } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
      <View style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: radius.md, backgroundColor: colors.field }}>
        <PhosphorIcon name="lock" color={colors.ink} />
      </View>
      <Txt style={{ flex: 1 }}>Peso · <Txt v="mono">{formatKg1(kg)}</Txt></Txt>
      <Txt v="small" color="muted">Solo tú</Txt>
    </View>
  );
}
