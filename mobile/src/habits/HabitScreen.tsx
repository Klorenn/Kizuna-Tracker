import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { monthNav, monthOf, parseMonthParam, type MonthKey } from "@/domain/calendar";
import { checkinDateAllowed } from "@/domain/checkin-window";
import { addDays, localDate, safeTimeZone } from "@/domain/dates";
import { weekdaysLabel } from "@/domain/weekdays";
import { WeeklyBars } from "../charts/WeeklyBars";
import { useSaved } from "../data/use-saved";
import { useOpen } from "../nav/open-path";
import { CardioProgress } from "../resumen/CardioProgress";
import { QuantityProgress } from "../resumen/QuantityProgress";
import { ReadingProgress } from "../resumen/ReadingProgress";
import { TimeProgress } from "../resumen/TimeProgress";
import { WatchProgress } from "../resumen/WatchProgress";
import { WorkoutProgress } from "../resumen/WorkoutProgress";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, IconButton, Screen, SectionHeader, Txt } from "../ui";
import { loadHabitDetail, loadHabitMonth, loadHabitMonths, type HabitDetail, type HabitProgress } from "./data";
import { HabitGoals } from "./HabitGoals";
import { HabitTile, VISIBILITY_LABEL, VisibilityIcon } from "./HabitIcon";
import { HabitMissing } from "./HabitMissing";
import { HabitSettings } from "./HabitSettings";
import { LoadFailed } from "./LoadFailed";
import { MonthCalendar } from "./MonthCalendar";
import { MonthOverviewGrid } from "./MonthOverviewGrid";

/** `/habitos/[id]`: streaks, calendar, progress of its log, goals and settings of one habit. */
export function HabitScreen() {
  const { id, mes, vista } = useLocalSearchParams<{ id: string; mes?: string; vista?: string }>();
  const client = useQueryClient();
  const open = useOpen();
  const [picked, setPicked] = useState<MonthKey | undefined>(mes);
  const [byMonths, setByMonths] = useState(vista === "meses");

  const habit = useSaved(["habito", id], (c, u) => loadHabitDetail(c, u, id));
  // before the first read the phone's own zone tells the month, so the calendar is asked at the same time
  const today = localDate(new Date(), habit.data?.timezone ?? safeTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone));
  const month = parseMonthParam(picked, { current: monthOf(today), earliest: habit.data?.earliest ?? "0000-00" });
  const days = useSaved(["habito", id, "mes", month], (c, u) => loadHabitMonth(c, u, id, month));
  // pulling down reads the page and whatever month is on it
  const refresh = () => client.invalidateQueries({ predicate: (q) => q.queryKey[1] === "habito" && q.queryKey[2] === id });

  const h = habit.data;
  return (
    <Screen back saved={{ ...habit, refresh }} actions={h ? <IconButton icon="pencil-simple" color="accent" size={22} label={`Editar ${h.name}`} onPress={() => open(`/habitos/${id}/editar`)} /> : null}>
      {h ? (
        <>
          <Header habit={h} />
          {byMonths ? (
            <Months habit={h} month={month} onCalendar={() => setByMonths(false)} onPick={(m) => { setPicked(m); setByMonths(false); }} />
          ) : (
            <View style={{ gap: 8 }}>
              <SectionHeader label="Calendario" action="Ver por meses" onAction={() => setByMonths(true)} />
              {/* thin side padding: seven day cells of 44 px fit from 360 px wide */}
              <Card style={{ paddingHorizontal: 4, paddingVertical: 16 }}>
                <MonthCalendar
                  month={month}
                  today={today}
                  habits={[h]}
                  days={days.data ?? {}}
                  mode="single"
                  {...pick(monthNav(month, { current: monthOf(today), earliest: h.earliest }))}
                  onMonth={setPicked}
                  loading={days.data === undefined}
                  note={h.frequency.type === "weekly" ? `Meta: ${h.frequency.target} por semana.` : undefined}
                  yesterdayOpen={checkinDateAllowed(new Date(), h.timezone, addDays(today, -1))}
                />
                {days.data === undefined && days.failed && !days.refreshing ? <View style={{ paddingHorizontal: 8 }}><LoadFailed onRetry={() => void days.refresh()} /></View> : null}
              </Card>
            </View>
          )}
          {h.progress ? (
            <View style={{ gap: 8 }}>
              <SectionHeader label="Progreso" />
              <Progress habitId={id} month={monthOf(today)} today={today} progress={h.progress} onRetry={() => void refresh()} />
            </View>
          ) : null}
          <Weeks habit={h} />
          <HabitGoals result={h.goals} onRetry={() => void refresh()} />
          <View style={{ gap: 8 }}>
            <SectionHeader label="Ajustes" />
            <HabitSettings habitId={id} name={h.name} visibility={h.visibility} />
          </View>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Button style={{ flex: 1 }} variant="secondary" icon="pencil-simple" label="Editar" onPress={() => open(`/habitos/${id}/editar`)} />
            <Button style={{ flex: 1 }} icon="trophy" label="Retar a un amigo" onPress={() => open(`/retos/nuevo?habito=${id}`)} />
          </View>
        </>
      ) : h === null ? (
        <HabitMissing />
      ) : null}
    </Screen>
  );
}

const pick = ({ prev, next }: { prev: MonthKey | null; next: MonthKey | null }) => ({ prev, next });

function Header({ habit: h }: { habit: HabitDetail }) {
  const { habitColor } = useTheme();
  const f = h.frequency;
  const meta = [
    f.type === "weekly" ? `${f.target} por semana` : f.weekdays ? weekdaysLabel(f.weekdays) : "Diario",
    h.requiresPhoto ? "foto en vivo" : null,
    VISIBILITY_LABEL[h.visibility].toLowerCase(),
  ].filter(Boolean);
  const unit = (n: number) => (f.type === "daily" ? (n === 1 ? "día" : "días") : n === 1 ? "semana" : "semanas");
  const streak = (label: string, n: number, bar?: string) => (
    <Card bar={bar} style={{ flex: 1, padding: 16, paddingLeft: bar ? 19 : 16 }}>
      <Txt v="small" color="muted">{label}</Txt>
      <View accessible accessibilityLabel={`${n} ${unit(n)}`} style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
        <Txt v="mono" style={{ fontSize: 40, lineHeight: 46, letterSpacing: -0.8 }}>{n}</Txt>
        <Txt v="small" color="muted">{unit(n)}</Txt>
      </View>
    </Card>
  );
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <HabitTile icon={h.icon} color={h.color} size={48} />
        <View style={{ flex: 1 }}>
          <Txt v="display" accessibilityRole="header" numberOfLines={1}>{h.name}</Txt>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <VisibilityIcon value={h.visibility} />
            <Txt v="small" color="muted" style={{ flex: 1 }}>{meta.join(" · ")}</Txt>
          </View>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 12 }}>
        {streak("Racha actual", h.streaks.current, habitColor(h.color))}
        {streak("Mejor racha", h.streaks.best)}
      </View>
    </>
  );
}

function Months({ habit, month, onCalendar, onPick }: { habit: HabitDetail; month: MonthKey; onCalendar: () => void; onPick: (m: MonthKey) => void }) {
  const months = useSaved(["habito", habit.id, "meses"], (c, u) => loadHabitMonths(c, u, habit.id));
  const n = months.data?.length;
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader label={n === 1 ? "Este mes" : n ? `Últimos ${n} meses` : "Por meses"} action="Ver calendario" onAction={onCalendar} />
      {months.data ? (
        <MonthOverviewGrid mode="single" color={habit.color} items={months.data.map((overview) => ({ overview, selected: overview.month === month }))} onPick={onPick} />
      ) : months.failed && !months.refreshing ? (
        <LoadFailed onRetry={() => void months.refresh()} />
      ) : (
        <Txt v="small" color="muted">Cargando</Txt>
      )}
    </View>
  );
}

function Weeks({ habit }: { habit: HabitDetail }) {
  const target = habit.frequency.type === "weekly" ? habit.frequency.target : 7;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ flex: 1 }}><SectionHeader label="Últimas 8 semanas" /></View>
        <Txt v="section" color="muted">{`Meta ${target}`}</Txt>
      </View>
      <Card pad>
        <WeeklyBars data={habit.weeks} target={target} color={habit.color} />
        <Txt v="small" color="muted">Barras grises: semanas bajo la meta.</Txt>
      </Card>
    </View>
  );
}

function Progress({ progress, onRetry, ...page }: { habitId: string; month: MonthKey; today: string; progress: HabitProgress; onRetry: () => void }) {
  switch (progress.kind) {
    case "failed":
      return <LoadFailed onRetry={onRetry} />;
    case "reading":
      return <ReadingProgress {...page} books={progress.books} entries={progress.entries} todayEntry={progress.todayEntry} knownPage={progress.knownPage} />;
    case "workout":
      return <WorkoutProgress {...page} exercises={progress.exercises} sets={progress.sets} sessions={progress.sessions} visits={progress.visits} todayEntry={progress.todayEntry} pendingDate={progress.pendingDate} />;
    case "time":
      return <TimeProgress {...page} entries={progress.entries} todayEntry={progress.todayEntry} />;
    case "watch":
      return <WatchProgress {...page} media={progress.media} entries={progress.entries} todayEntry={progress.todayEntry} seenEpisodes={progress.seenEpisodes} />;
    case "cardio":
      return <CardioProgress {...page} entries={progress.entries} todayEntry={progress.todayEntry} />;
    case "quantity":
      return <QuantityProgress habitId={page.habitId} month={page.month} config={progress.config} entries={progress.entries} doneDates={progress.doneDates} />;
  }
}
