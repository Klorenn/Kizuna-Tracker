import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, PanResponder, Pressable, View } from "react-native";
import { WEEKDAY_LETTERS, WEEKDAY_NAMES, monthGrid, monthOf, monthTitle, type MonthKey } from "@/domain/calendar";
import type { LocalDate } from "@/domain/types";
import { dayAriaLabel, onlyRejected, type HabitDay } from "@/lib/calendar-days";
import { navDir, swipeDirection, swipeStarted } from "@/lib/calendar-nav";
import { useTheme } from "../theme/ThemeProvider";
import { IconButton, TextButton, Txt } from "../ui";
import { DaySheet, type CalendarHabitView } from "./DaySheet";
import { habitSoft } from "./HabitIcon";

export type { CalendarHabitView } from "./DaySheet";

const MAX_MARKS = 4;
const EASE = Easing.bezier(0.32, 0.72, 0, 1);

export type MonthCalendarProps = {
  month: MonthKey;
  today: LocalDate;
  habits: CalendarHabitView[];
  /** day summaries of the month, up to today (`loadMonthDays`) */
  days: Record<LocalDate, HabitDay[]>;
  /** one habit filled day by day, or a dot per habit */
  mode: "single" | "all";
  /** the months the arrows and a swipe go to; null at each end (`monthNav`) */
  prev: MonthKey | null;
  next: MonthKey | null;
  /** the month is the screen's state (on the web it is `?mes=`) */
  onMonth: (month: MonthKey) => void;
  /** `days` of this month is still being read: dimmed, its days do not open */
  loading?: boolean;
  note?: string;
  /** the owner's weigh-ins by date, only on the owner's own calendar */
  weights?: Record<LocalDate, number>;
  yesterdayOpen?: boolean;
};

/** Month calendar: arrows, swipe and "Hoy" change the month; a day opens its sheet. */
export function MonthCalendar({ month, today, habits, days, mode, prev, next, onMonth, loading = false, note, weights, yesterdayOpen = false }: MonthCalendarProps) {
  const theme = useTheme();
  const { colors } = theme;
  const [selected, setSelected] = useState<LocalDate | null>(null);
  const [shown, setShown] = useState(month);
  if (shown !== month) {
    setShown(month);
    setSelected(null);
  }

  const x = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const still = useRef(false); // "reduce motion" is on
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => (still.current = on), () => undefined);
  }, []);
  // the new month slides in from the side it came from
  const before = useRef(month);
  useLayoutEffect(() => {
    const from = before.current;
    before.current = month;
    if (from === month) return;
    x.setValue(still.current ? 0 : navDir(from, month) === "next" ? 24 : -24);
    if (still.current) return;
    fade.setValue(0);
    const run = Animated.parallel([x, fade].map((v) => Animated.timing(v, { toValue: v === x ? 0 : 1, duration: 220, easing: EASE, useNativeDriver: true })));
    run.start();
    return () => run.stop();
  }, [month, x, fade]);

  // the finger drags the grid; far enough it turns the page, and a short drift still opens the day it started on
  const pressed = useRef<LocalDate | null>(null);
  const live = useRef({ prev, next, onMonth });
  live.current = { prev, next, onMonth };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => {
        pressed.current = null; // a new touch: its day, if any, says so next (onPressIn)
        return false;
      },
      onMoveShouldSetPanResponderCapture: (_e, g) => swipeStarted(g.dx, g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => {
        if (!still.current) x.setValue(g.dx * ((g.dx < 0 ? live.current.next : live.current.prev) ? 0.35 : 0.1));
      },
      onPanResponderRelease: (_e, g) => {
        const dir = swipeDirection({ dx: g.dx, dy: g.dy, cancelled: false });
        const to = dir && live.current[dir];
        if (to) return live.current.onMonth(to);
        settle();
        if (!dir && pressed.current) setSelected(pressed.current);
      },
      onPanResponderTerminate: () => settle(),
    }),
  ).current;
  function settle() {
    Animated.timing(x, { toValue: 0, duration: 200, easing: EASE, useNativeDriver: true }).start();
  }

  const title = monthTitle(month);
  const names = Object.fromEntries(habits.map((h) => [h.id, h.name]));
  const colorOf = (id: string) => theme.habitColor(habits.find((h) => h.id === id)?.color);
  const lists = Object.values(days);
  const has = (s: HabitDay["status"]) => lists.some((list) => list.some((e) => e.status === s));
  const single = mode === "single" ? habits[0] : null;
  const height = mode === "all" ? 48 : 44;

  function face(date: LocalDate, entries: HabitDay[]): ReactNode {
    const n = Number(date.slice(8));
    const isToday = date === today;
    const ring = selected === date ? { borderWidth: 2, borderColor: colors.accent } : isToday ? { borderWidth: 1.5, borderColor: colors.ink } : { borderWidth: 2, borderColor: "transparent" };
    const dashed = { borderWidth: 1, borderStyle: "dashed", borderColor: colors.outlineStrong } as const;
    const status = single ? entries[0]?.status : undefined;
    const size = single ? 36 : 28;
    const strong = isToday || entries.some((e) => e.status === "done") || status === "partial";
    const fill = !single
      ? onlyRejected(entries) ? dashed : null // only a rejected photo that day: a shape, explained in the legend
      : status === "done" ? { backgroundColor: theme.habitColor(single.color) }
      : status === "partial" ? { backgroundColor: habitSoft(theme, single.color) }
      : status === "rejected" ? dashed : null;
    const marks = entries.filter((e) => e.status === "done" || e.status === "partial");
    return (
      <>
        <View style={[{ padding: 2, borderRadius: 999 }, ring]}>
          <View style={[{ width: size, height: size, alignItems: "center", justifyContent: "center", borderRadius: size / 2, opacity: status === "rest" ? 0.6 : 1 }, fill]}>
            <Txt v={strong ? "mono" : "monoSmall"} color={status === "done" ? "habitOn" : status === "rest" ? "muted" : "ink"} style={{ fontSize: 13, lineHeight: 18 }}>{n}</Txt>
          </View>
          {entries.some((e) => e.status === "frozen") ? <Txt style={{ position: "absolute", top: -4, right: -4, fontSize: 11, lineHeight: 14 }}>❄️</Txt> : null}
        </View>
        {single ? null : (
          <View style={{ height: 6, flexDirection: "row", alignItems: "center", gap: 2 }}>
            {(marks.length > MAX_MARKS ? marks.slice(0, MAX_MARKS - 1) : marks).map((e) => (
              <Dot key={e.habitId} size={6} color={colorOf(e.habitId)} hollow={e.status === "partial"} />
            ))}
            {marks.length > MAX_MARKS ? <Dot size={6} color={colors.outlineStrong} hollow /> : null}
          </View>
        )}
      </>
    );
  }

  function cell(date: LocalDate, inMonth: boolean) {
    const box = { flex: 1, height, alignItems: "center", justifyContent: "center", gap: 2 } as const;
    if (!inMonth || date > today)
      return (
        <View key={date} importantForAccessibility={inMonth ? "auto" : "no-hide-descendants"} style={box}>
          <Txt v="monoSmall" color="outlineStrong" style={{ fontSize: 13, opacity: inMonth ? 1 : 0.5 }}>{Number(date.slice(8))}</Txt>
        </View>
      );
    const entries = days[date] ?? [];
    return (
      <Pressable
        key={date}
        accessibilityRole="button"
        accessibilityLabel={dayAriaLabel(date, today, entries, names)}
        accessibilityState={{ selected: selected === date, disabled: loading }}
        disabled={loading}
        onPressIn={() => { pressed.current = date; }}
        onPress={() => setSelected(date)}
        style={box}
      >
        {face(date, entries)}
      </Pressable>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 8 }}>
        <Txt v="subtitle" accessibilityRole="header" accessibilityLiveRegion="polite" style={{ flex: 1 }}>
          {title.name} <Txt v="mono" color="muted">{title.year}</Txt>
        </Txt>
        {month !== monthOf(today) ? <View style={{ paddingHorizontal: 8 }}><TextButton label="Hoy" onPress={() => onMonth(monthOf(today))} /></View> : null}
        <IconButton icon="caret-left" label="Mes anterior" disabled={!prev} onPress={() => prev && onMonth(prev)} />
        <IconButton icon="caret-right" label="Mes siguiente" disabled={!next} onPress={() => next && onMonth(next)} />
      </View>

      <View {...pan.panHandlers} accessibilityState={{ busy: loading }} style={{ gap: 4, overflow: "hidden" }}>
        <View style={{ flexDirection: "row" }}>
          {WEEKDAY_LETTERS.map((d, i) => <Txt key={d} v="section" color="muted" center accessibilityLabel={WEEKDAY_NAMES[i]} style={{ flex: 1 }}>{d}</Txt>)}
        </View>
        <Animated.View style={{ opacity: fade, transform: [{ translateX: x }] }}>
          <View style={{ opacity: loading ? 0.6 : 1 }}>
            {monthGrid(month).map((week) => <View key={week[0].date} style={{ flexDirection: "row" }}>{week.map((d) => cell(d.date, d.inMonth))}</View>)}
          </View>
        </Animated.View>
      </View>

      <View style={{ gap: 6, paddingHorizontal: 8 }}>
        <View accessibilityLabel={single ? "Leyenda" : "Colores de tus hábitos"} style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 6 }}>
          {single ? (
            <>
              <Legend label="Hecho" dot={<Dot color={theme.habitColor(single.color)} />} />
              {has("partial") ? <Legend label="En progreso" dot={<Dot color={habitSoft(theme, single.color)} />} /> : null}
              {has("rejected") ? <Legend label="Foto rechazada" dot={<Dot color={colors.outlineStrong} hollow dashed />} /> : null}
              <Legend label="Hoy" dot={<Dot color={colors.ink} hollow />} />
            </>
          ) : (
            habits.map((h) => <Legend key={h.id} label={h.name} dot={<Dot color={theme.habitColor(h.color)} />} />)
          )}
        </View>
        {!single && has("partial") ? <Txt v="small" color="muted">Punto lleno: hecho. Punto hueco: en progreso.</Txt> : null}
        {has("frozen") ? <Txt v="small" color="muted">❄️ Un protector salvó tu racha ese día.</Txt> : null}
        {single && has("rest") ? <Txt v="small" color="muted">Días tenues: descansa, no corta la racha.</Txt> : null}
        {!single && lists.some(onlyRejected) ? <Legend label="Borde punteado: foto rechazada, no cuenta." dot={<Dot color={colors.outlineStrong} hollow dashed />} /> : null}
        {note ? <Txt v="small" color="muted">{note}</Txt> : null}
        <Txt v="small" color="muted">Toca un día para ver el detalle.</Txt>
      </View>

      {selected ? (
        <DaySheet date={selected} today={today} entries={days[selected] ?? []} habits={habits} single={mode === "single"} onClose={() => setSelected(null)} weightKg={weights?.[selected] ?? null} yesterdayOpen={yesterdayOpen} />
      ) : null}
    </View>
  );
}

function Dot({ color, size = 10, hollow = false, dashed = false }: { color: string; size?: number; hollow?: boolean; dashed?: boolean }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, ...(hollow ? { borderWidth: dashed ? 1 : 1.5, borderColor: color, borderStyle: dashed ? "dashed" : "solid" } : { backgroundColor: color }) }} />;
}

function Legend({ label, dot }: { label: string; dot: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      {dot}
      <Txt v="small" color="muted" style={{ flexShrink: 1 }}>{label}</Txt>
    </View>
  );
}
