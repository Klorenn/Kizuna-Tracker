import { Image } from "expo-image";
import { Pressable, View } from "react-native";
import { dayHeading } from "@/domain/calendar";
import { addDays } from "@/domain/dates";
import type { HabitColor } from "@/domain/habit-colors";
import type { LogType } from "@/domain/logs";
import type { LocalDate } from "@/domain/types";
import { hasRecords, type HabitDay } from "@/lib/calendar-days";
import { REJECT_LABEL } from "@/lib/challenge-form";
import { dayRegisterTarget } from "@/lib/day-register";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Button, FieldNote, Sheet, TextButton, Txt, usePhotoZoom } from "../ui";
import { DayLogDetail, WeightRow } from "./DayLogDetail";
import { HabitTile } from "./HabitIcon";
import { useReturnTo } from "./use-return-to";
import { useSignedUrls } from "./use-signed-urls";

export type CalendarHabitView = {
  id: string;
  name: string;
  color: HabitColor;
  icon: string;
  /** habits with a detailed log show it (or "Registrar entrenamiento") on days with a check-in */
  logType?: LogType;
  /** a photo habit registers from the camera, not from a plain check-in */
  requiresPhoto?: boolean;
};

const STATUS = {
  done: { icon: "check-circle", label: "Hecho", color: "ink" },
  partial: { icon: "circle-half", label: "En progreso", color: "ink" },
  pending: { icon: "clock", label: "Pendiente", color: "muted" },
  frozen: { icon: null, label: "Salvado por un protector", color: "ink" },
  rest: { icon: "minus-circle", label: "Descansa", color: "muted" },
  none: { icon: "minus-circle", label: "No registrado", color: "muted" },
} as const;

function Status({ entry }: { entry: HabitDay }) {
  const { colors } = useTheme();
  if (entry.status === "rejected")
    return (
      <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 2, paddingLeft: 8, paddingRight: 10, borderRadius: 999, backgroundColor: colors.alertSoft }}>
        <PhosphorIcon name="warning-circle" size={16} color={colors.alert} />
        <Txt v="small">Rechazada · {REJECT_LABEL[entry.rejectReason ?? "other"]}</Txt>
      </View>
    );
  const s = STATUS[entry.status];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      {s.icon ? <PhosphorIcon name={s.icon} size={16} color={colors[s.color]} /> : <Txt v="small" importantForAccessibility="no">❄️</Txt>}
      <Txt v="small" color={s.color}>{s.label}</Txt>
    </View>
  );
}

function Thumb({ url, alt, label }: { url: string | null | undefined; alt: string; label: string | null }) {
  const { colors, radius } = useTheme();
  const zoom = usePhotoZoom();
  return (
    <View style={{ width: 64, gap: 4 }}>
      <Pressable
        accessibilityRole={url ? "button" : "image"}
        accessibilityLabel={url ? alt : url === null ? "Foto no disponible" : "Cargando foto"}
        disabled={!url}
        onPress={() => url && zoom({ uri: url, label: alt })}
        style={{ width: 64, height: 64, alignItems: "center", justifyContent: "center", overflow: "hidden", borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.field }}
      >
        {url ? <Image source={{ uri: url }} contentFit="cover" style={{ width: 64, height: 64 }} /> : url === null ? <PhosphorIcon name="image-broken" color={colors.muted} /> : null}
      </Pressable>
      {label ? <Txt v="label" color="muted" numberOfLines={1}>{label}</Txt> : null}
    </View>
  );
}

/** Day detail: every habit of that day with its status, steps, time and proof photos. */
export function DaySheet({ date, today, entries, habits, single, onClose, weightKg, yesterdayOpen = false }: {
  date: LocalDate;
  today: LocalDate;
  entries: HabitDay[];
  habits: CalendarHabitView[];
  /** the page of one habit */
  single: boolean;
  onClose: () => void;
  /** that day's weigh-in, only on the owner's own calendar */
  weightKg?: number | null;
  /** yesterday stays markable until local noon (the server decides) */
  yesterdayOpen?: boolean;
}) {
  const { colors, habitColor } = useTheme();
  const open = useOpen();
  const returnTo = useReturnTo();
  const records = hasRecords(entries);
  const shown = records ? entries : [];
  const urls = useSignedUrls(shown.flatMap((e) => e.photos.map((p) => p.path)));
  // the sheet is a window over the whole app: it closes before another screen opens
  const leave = (path: string) => {
    onClose();
    if (path === "/") returnTo(path);
    else open(path);
  };
  const divider = { borderTopWidth: 1, borderTopColor: colors.line };
  return (
    <Sheet open title={dayHeading(date, today)} onClose={onClose}>
      {records ? (
        <View>
          {shown.map((e, i) => {
            const habit = habits.find((h) => h.id === e.habitId);
            if (!habit) return null;
            const checked = e.status === "done" || e.status === "rejected";
            const type = habit.logType ?? "none";
            return (
              <View key={e.habitId} style={[{ flexDirection: "row", gap: 12, paddingBottom: 12, paddingTop: i ? 12 : 0 }, i ? divider : null]}>
                <HabitTile icon={habit.icon} color={habit.color} />
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
                    <Txt v="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>{habit.name}</Txt>
                    {e.time ? <Txt v="monoSmall" color="muted" accessibilityLabel={`a las ${e.time}`}>{e.time}</Txt> : null}
                  </View>
                  <Status entry={e} />
                  {e.items ? <Txt v="small" color="muted"><Txt v="small">{`${e.items.done} de ${e.items.total}`}</Txt>{`: ${e.items.labels.join(", ")}`}</Txt> : null}
                  {/* sums under the goal: no check-in yet, but the day has its list */}
                  {type !== "none" && (checked || (type === "quantity" && e.log?.kind === "quantity")) ? (
                    <DayLogDetail log={e.log} habitId={habit.id} logType={type} date={date} isToday={date === today} hasCheckin={checked} color={habitColor(habit.color)} onOpen={leave} />
                  ) : null}
                  {e.photos.length > 0 ? (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 4 }}>
                      {e.photos.map((p) => <Thumb key={p.path} url={urls[p.path]} alt={`Foto de ${habit.name}${p.label ? `, ${p.label}` : ""}`} label={p.label} />)}
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
          {weightKg != null ? <View style={divider}><WeightRow kg={weightKg} /></View> : null}
        </View>
      ) : weightKg != null ? (
        <WeightRow kg={weightKg} /> // a weigh-in is a record: no "Sin registros"
      ) : (
        <EmptyDay date={date} today={today} habit={single ? habits[0] : undefined} onLeave={leave} />
      )}
      {yesterdayOpen && date === addDays(today, -1) ? <YesterdayMarks date={date} habits={habits.filter((h) => !h.logType || h.logType === "none")} entries={entries} /> : null}
    </Sheet>
  );
}

function EmptyDay({ date, today, habit, onLeave }: { date: LocalDate; today: LocalDate; habit: CalendarHabitView | undefined; onLeave: (path: string) => void }) {
  const mark = useAction();
  const target = habit ? dayRegisterTarget(habit, date, today) : null;
  function register() {
    if (!habit || !target) return;
    if (!target.needsCheckin) return onLeave(target.href);
    void mark.run(() => actions.habitos.checkInOn(habit.id, date), { success: () => onLeave(target.href) });
  }
  return (
    <View style={{ alignItems: "center", gap: 4, paddingBottom: 16 }}>
      <Txt v="bodyMedium" center>Sin registros este día</Txt>
      {target ? (
        <TextButton label={target.label} disabled={mark.pending} onPress={register} />
      ) : date === today ? (
        <TextButton label="Ir a Hoy para marcar" onPress={() => onLeave("/")} />
      ) : (
        <Txt v="small" color="muted" center>{habit ? `No marcaste ${habit.name} este día.` : "No marcaste ningún hábito."}</Txt>
      )}
      <FieldNote error={mark.error} />
    </View>
  );
}

/** Until local noon, yesterday's plain habits can still be marked or undone. */
function YesterdayMarks({ date, habits, entries }: { date: LocalDate; habits: CalendarHabitView[]; entries: HabitDay[] }) {
  const { colors } = useTheme();
  const mark = useAction();
  if (habits.length === 0) return null;
  return (
    <View style={{ gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line }}>
      <Txt v="small" color="muted">Hasta el mediodía puedes marcar ayer.</Txt>
      {habits.map((h) => {
        const entry = entries.find((e) => e.habitId === h.id);
        const done = entry?.status === "done" && entry.photos.length === 0;
        return (
          <Button
            key={h.id}
            variant="secondary"
            label={done ? `Deshacer ${h.name}` : `Marcar ${h.name}`}
            disabled={mark.pending}
            onPress={() => void mark.run(async () => (done ? actions.habitos.undoCheckIn(h.id, "yesterday") : actions.habitos.checkInOn(h.id, date)))}
          />
        );
      })}
      <FieldNote error={mark.error} />
    </View>
  );
}
