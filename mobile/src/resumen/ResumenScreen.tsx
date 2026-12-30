import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { unitLabel } from "@/app/(app)/resumen/resumen-data";
import { earliestMonth, monthNav, monthOf, monthTitle, parseMonthParam, recentMonths, type MonthKey } from "@/domain/calendar";
import { checkinDateAllowed } from "@/domain/checkin-window";
import { addDays, localDate } from "@/domain/dates";
import { habitStreaks } from "@/domain/streaks";
import type { LocalDate } from "@/domain/types";
import { frequencyFromRow } from "@/domain/weekdays";
import { monthOverview } from "@/lib/calendar-days";
import { ALL_HABITS, monthlyCounts, monthlyStack, profileStreaks, stackRows, weeklyCounts } from "@/lib/stats";
import { MonthlyBars, StackedBars, WeeklyBars } from "../charts";
import { useSaved } from "../data/use-saved";
import { HabitSwitcher } from "../habits/HabitSwitcher";
import { MonthCalendar } from "../habits/MonthCalendar";
import { MonthOverviewGrid } from "../habits/MonthOverviewGrid";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, EmptyState, Screen, SectionHeader, TextButton, Txt } from "../ui";
import { FreezeCard } from "./FreezeCard";
import { loadResumen, loadResumenMonth, type Resumen } from "./load";
import { LogMonthCards } from "./LogMonthCards";
import { Blocks } from "./logs";
import { SideNote } from "./parts";

export function ResumenScreen() {
  const client = useQueryClient();
  const saved = useSaved(["resumen", "inicio"], loadResumen);
  // the tab stays mounted, and a check-in made in Hoy meanwhile (which marks the copies as old) changes everything here
  const opened = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (opened.current) void client.refetchQueries({ type: "active", stale: true, predicate: (q) => q.queryKey[1] === "resumen" });
      opened.current = true;
    }, [client]),
  );
  return (
    <Screen title="Resumen" saved={saved}>
      {saved.data ? <Content data={saved.data} /> : null}
    </Screen>
  );
}

function Registros({ data }: { data: Resumen }) {
  if (data.cards.length === 0) return null;
  return (
    <>
      <SectionHeader label={`Registros · ${monthTitle(data.cardsMonth).name}`} />
      <LogMonthCards cards={data.cards} />
    </>
  );
}

function Streak({ label, value, unit, color }: { label: string; value: number; unit: "days" | "weeks"; color?: string }) {
  return (
    <Card bar={color} style={{ flex: 1, padding: 16, paddingLeft: color ? 19 : 16 }}>
      <Txt v="small" color="muted">{label}</Txt>
      <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 6 }}>
        <Txt v="mono" style={{ fontSize: 40, lineHeight: 46, letterSpacing: -0.8 }}>{value}</Txt>
        <Txt v="small" color="muted">{unitLabel(value, unit)}</Txt>
      </View>
    </Card>
  );
}

function Content({ data }: { data: Resumen }) {
  const open = useOpen();
  const { colors, habitColor } = useTheme();
  const params = useLocalSearchParams<{ h?: string; mes?: string; vista?: string }>();
  // what the web keeps in the URL: ?h=, ?mes= and ?vista=meses
  const [h, setH] = useState(params.h);
  const [mes, setMes] = useState(params.mes);
  const [monthsView, setMonthsView] = useState(params.vista === "meses");
  useEffect(() => {
    // a link opened while the tab was already there
    if (params.h) setH(params.h);
    if (params.mes) setMes(params.mes);
    if (params.vista) setMonthsView(params.vista === "meses");
  }, [params.h, params.mes, params.vista]);

  const { habits, hasPlus, timezone } = data;
  if (habits.length === 0)
    return (
      <Blocks>
        <Card>
          <EmptyState
            title="Todavía no tienes hábitos"
            body="Cuando marques tus primeros check-ins verás aquí tus rachas y gráficos."
            action={<Button label="Crear hábito" icon="plus" small style={{ alignSelf: "center" }} onPress={() => open("/habitos/nuevo")} />}
          />
        </Card>
        <Registros data={data} />
      </Blocks>
    );

  const today = localDate(new Date(), timezone);
  const picked = habits.find((x) => x.id === h);
  const showAll = habits.length > 1 && !picked;
  const habit = picked ?? habits[0];
  const selected = showAll ? habits : [habit];
  const since = (x: { created_at: string }): LocalDate => localDate(new Date(x.created_at), timezone);
  const current = monthOf(today);
  const earliest = earliestMonth(selected.flatMap((x) => [x.first, since(x)]), current);
  const month = parseMonthParam(mes, { current, earliest });
  const monthCount = hasPlus ? 12 : 6;

  const overview = () => {
    const doneByDay: Record<LocalDate, number> = {};
    for (const x of selected) for (const d of new Set(x.dates)) doneByDay[d] = (doneByDay[d] ?? 0) + 1;
    const starts = selected.map((x) => ({ since: since(x), weekdays: x.weekdays, schedule: x.schedule }));
    const months = recentMonths(current, earliest, hasPlus ? 36 : 12);
    return (
      <>
        <SectionHeader label={months.length === 1 ? "Este mes" : `Últimos ${months.length} meses`} action="Ver calendario" onAction={() => setMonthsView(false)} />
        <MonthOverviewGrid
          mode={showAll ? "all" : "single"}
          color={showAll ? undefined : habit.color}
          items={months.map((m) => ({ overview: monthOverview(m, doneByDay, starts, today), selected: m === month }))}
          onPick={(m) => {
            setMes(m);
            setMonthsView(false);
          }}
        />
      </>
    );
  };
  const calendar = monthsView ? (
    overview()
  ) : (
    <>
      <SectionHeader label="Calendario" action="Ver por meses" onAction={() => setMonthsView(true)} />
      <Calendar data={data} habitId={showAll ? null : habit.id} month={month} earliest={earliest} today={today} onMonth={setMes} />
    </>
  );
  const top = (current: { value: number; unit: "days" | "weeks" }, best: { value: number; unit: "days" | "weeks" }) => (
    <>
      <HabitSwitcher habits={habits.map((x) => ({ id: x.id, name: x.name, color: x.color }))} value={showAll ? ALL_HABITS : habit.id} allValue={ALL_HABITS} onChange={setH} />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Streak label="Racha actual" {...current} color={showAll ? colors.accent : habitColor(habit.color)} />
        <Streak label="Mejor racha" {...best} />
      </View>
      {data.freezes ? <FreezeCard {...data.freezes} plus={hasPlus} /> : null}
      <Registros data={data} />
      <SideNote label="Por mes" note="Check-ins" />
    </>
  );

  if (showAll) {
    const streaks = profileStreaks(habits, today);
    const series = habits.map((x) => ({ id: x.id, name: x.name, color: x.color }));
    const weekly = stackRows(
      weeklyCounts([], 8, today).map((w) => w.weekStart),
      habits.map((x) => ({ id: x.id, counts: weeklyCounts(x.dates, 8, today).map((c) => c.count) })),
    );
    return (
      <Blocks>
        {top(streaks.current, streaks.best)}
        <Card pad>
          <StackedBars rows={monthlyStack(habits, monthCount, today)} series={series} kind="month" />
        </Card>
        <SideNote label="Últimas 8 semanas" note="Check-ins" />
        <Card pad>
          <StackedBars rows={weekly} series={series} kind="week" />
        </Card>
        {calendar}
      </Blocks>
    );
  }

  const frequency = frequencyFromRow(habit);
  const { current: now, best, unit } = habitStreaks(frequency, habit.dates, today, habit.frozen, habit.schedule);
  const target = frequency.type === "weekly" ? frequency.target : 7;
  return (
    <Blocks>
      {top({ value: now, unit }, { value: best, unit })}
      <Card pad>
        <MonthlyBars data={monthlyCounts(habit.dates, monthCount, today)} color={habit.color} />
      </Card>
      <SideNote label="Últimas 8 semanas" note={`Meta ${target}`} />
      <Card pad style={{ gap: 8 }}>
        <WeeklyBars data={weeklyCounts(habit.dates, 8, today)} target={target} color={habit.color} />
        <Txt v="small" color="muted">Barras grises: semanas bajo la meta.</Txt>
      </Card>
      {calendar}
    </Blocks>
  );
}

/** One month, read apart (every habit at once, so switching habits reads nothing). */
function Calendar({ data, habitId, month, earliest, today, onMonth }: { data: Resumen; habitId: string | null; month: MonthKey; earliest: MonthKey; today: LocalDate; onMonth: (m: MonthKey) => void }) {
  const { habits, timezone } = data;
  // a new habit or a streak freeze makes a different calendar
  const stamp = habits.map((x) => `${x.id}:${x.frozen.length}`).join();
  const saved = useSaved(["resumen", "mes", month, stamp], (c, u) => loadResumenMonth(c, u, data, month));
  const nav = monthNav(month, { current: monthOf(today), earliest });
  const shown = habitId ? habits.filter((x) => x.id === habitId) : habits;
  const all = saved.data?.days ?? {};
  const days = habitId ? Object.fromEntries(Object.entries(all).map(([d, list]) => [d, list.filter((x) => x.habitId === habitId)])) : all;
  const one = habitId ? shown[0] : null;
  return (
    // thin side padding: seven 44 px day cells fit from 360 px wide
    <Card style={{ paddingHorizontal: 4, paddingVertical: 16 }}>
      <MonthCalendar
        month={month}
        today={today}
        habits={shown.map((x) => ({ id: x.id, name: x.name, color: x.color, icon: x.icon, logType: x.logType, requiresPhoto: x.requires_photo }))}
        days={days}
        mode={habitId ? "single" : "all"}
        prev={nav.prev}
        next={nav.next}
        onMonth={onMonth}
        loading={!saved.data}
        weights={saved.data?.weights}
        yesterdayOpen={checkinDateAllowed(new Date(), timezone, addDays(today, -1))}
        note={one?.frequency_type === "weekly" ? `Meta: ${one.target_per_week ?? 1} por semana.` : undefined}
      />
      {!saved.data && saved.failed && !saved.refreshing ? (
        <View style={{ alignItems: "center", paddingHorizontal: 16 }}>
          <Txt v="small" center color="muted">No pudimos cargar este mes. Revisa tu conexión.</Txt>
          <TextButton label="Reintentar" onPress={() => void saved.refresh()} />
        </View>
      ) : null}
    </Card>
  );
}
