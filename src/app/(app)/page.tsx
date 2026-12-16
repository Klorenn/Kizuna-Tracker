import { TZDate } from "@date-fns/tz";
import { OfflineLink } from "@/components/OfflineLink";
import { Archive, Camera, Plus } from "@phosphor-icons/react/dist/ssr";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { redirect } from "next/navigation";
import { CatAnimation } from "@/components/brand/CatAnimation";
import { CatPreload } from "@/components/brand/CatPreload";
import { FirstCheckinCelebration } from "@/components/FirstCheckinCelebration";
import { FirstRunCard } from "@/components/FirstRunCard";
import { QuickStart } from "@/components/QuickStart";
import { DayCompleteWatcher } from "@/components/DayCompleteSheet";
import { HabitRow, type RowReading } from "@/components/HabitRow";
import { InstallPrompt } from "@/components/InstallPrompt";
import { HideInNative } from "@/components/NativeShell";
import { LoadFailed } from "@/components/LoadFailed";
import { OrderableHabits } from "@/components/OrderableHabits";
import { MonthFloorRow } from "@/components/map/MonthFloorRow";
import { PomodoroBannerLazy } from "@/components/PomodoroBannerLazy";
import { ScheduledHabits, type ScheduledHabit } from "@/components/ScheduledHabits";
import { NotificationBell } from "@/components/NotificationBell";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { checkinDateAllowed } from "@/domain/checkin-window";
import { addDays } from "@/domain/dates";
import { buildToday } from "@/domain/today";
import { hoyCatAssets } from "@/lib/motion/cat-animation";
import { firstRunSteps } from "@/lib/first-run";
import { shouldShowFirstRunCard } from "@/lib/first-day";
import { createServerClient } from "@/lib/supabase/server";
import { loadTodayData } from "@/lib/today-data";
import { tripChipForToday } from "@/domain/outing-memory";
import { loadMyMonth, type Rpc } from "@/lib/outings-data";
import { loadMyTrips } from "@/lib/trips-data";
import { getSessionUser, getViewerProfile } from "@/lib/viewer";

export default async function Home() {
  const supabase = await createServerClient();
  const user = await getSessionUser();
  if (!user) redirect("/bienvenida");
  const now = new Date();
  const rpc: Rpc = async (fn, args) => {
    const { data, error } = args ? await supabase.rpc(fn, args as never) : await supabase.rpc(fn);
    return { data, error: error ? { message: error.message } : null };
  };
  // the profile read starts with the habits: no serial level for it. The month is its own read.
  // "Empieza con Kizuna": head counts only; a failed read counts as done (never nag on an error)
  const has = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
    const { count, error } = await q;
    return error ? true : (count ?? 0) > 0;
  };
  const [data, month, trips, hasFriend, hasWebPush, hasDevicePush, totalCheckins, scheduled, archivedCount] = await Promise.all([
    loadTodayData(supabase, user.id, getViewerProfile(), now),
    loadMyMonth(rpc),
    loadMyTrips(rpc),
    has(
      supabase
        .from("friendships")
        .select("id", { count: "exact", head: true })
        .eq("status", "accepted")
        .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`),
    ),
    has(supabase.from("push_subscriptions").select("user_id", { count: "exact", head: true }).eq("user_id", user.id)),
    has(supabase.from("device_push_tokens").select("user_id", { count: "exact", head: true }).eq("user_id", user.id)),
    // the account's all-time check-in count decides "first check-in"; null on a failed read (never celebrates)
    supabase
      .from("checkins")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .then(({ count, error }) => (error ? null : (count ?? 0))),
    // habits waiting for their start day (decoration: a failed read shows none)
    supabase
      .from("habits")
      .select("id,name,icon,starts_on")
      .eq("user_id", user.id)
      .not("starts_on", "is", null)
      .order("starts_on")
      .then(({ data: rows }) => (rows ?? []).filter((h): h is ScheduledHabit => h.starts_on !== null)),
    // how many habits are archived, for the link at the foot of Hoy (decoration: a failed read shows none)
    supabase
      .from("habits")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .not("archived_at", "is", null)
      .is("starts_on", null)
      .then(({ count, error }) => (error ? 0 : (count ?? 0))),
  ]);
  if (!data.ok && data.missingProfile) redirect("/login?error=perfil");
  if (!data.ok) {
    // any failed read: a retry line, never rows built from partial data (zeros, an empty list, "add" on an existing log)
    return (
      <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-8">
        <div className="flex items-start justify-between gap-4">
          <h1 className="text-[44px] font-semibold leading-[1.1] tracking-[-0.02em] text-ink">Hoy</h1>
          <NotificationBell />
        </div>
        <LoadFailed href="/" />
      </main>
    );
  }

  const { today, timeZone, habits, items, itemChecks, todayCheckins, todayLogs, checkins, books, groupChips } = data;
  // A habit whose day has come and the cron has not started yet (it runs every 15 minutes): start it
  // now and load Hoy again with it. Only when something did start, so a refused habit never loops.
  if (scheduled.some((h) => h.starts_on <= today)) {
    const { data: started } = await supabase.rpc("activate_due_habits");
    if ((started ?? 0) > 0) redirect("/");
  }
  const waiting = scheduled.filter((h) => h.starts_on > today);
  const view = buildToday({
    habits,
    items,
    checkins,
    itemChecks,
    logs: todayLogs.logs,
    quantity: todayLogs.quantity,
    frozen: data.freezes?.byHabit,
    schedules: data.freezes?.schedules,
    today,
    timeZone: timeZone,
  });
  const checkinByHabit = new Map(todayCheckins.map((c) => [c.habit_id, c.id]));
  const readingFor = (habitId: string): RowReading => ({
    books,
    checkinId: checkinByHabit.get(habitId) ?? null,
    entry: todayLogs.readings[habitId]?.entry ?? null,
  });
  const allDone = view.total > 0 && view.doneCount === view.total;
  const label = `Hoy · ${format(new TZDate(now, timeZone), "EEE d MMM", { locale: es })}`;
  const chip = trips.ok
    ? tripChipForToday(
        trips.data.map((trip) => ({
          id: trip.id,
          name: trip.name,
          stops: trip.stops.map((stop) => ({ startsOn: stop.startsOn, endsOn: stop.endsOn })),
        })),
        today,
      )
    : null;
  const pct = view.total === 0 ? 0 : (view.doneCount / view.total) * 100;
  const steps = firstRunSteps({ hasHabit: habits.length > 0, hasFriend, hasPush: hasWebPush || hasDevicePush });

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-8">
      <div className="flex items-start justify-between gap-4">
        <h1 className="text-[44px] font-semibold leading-[1.1] tracking-[-0.02em] text-ink">Hoy</h1>
        <NotificationBell />
      </div>
      <HideInNative>
        <InstallPrompt />
      </HideInNative>
      <PomodoroBannerLazy
        userId={user.id}
        timeZone={timeZone}
        habits={view.rows.filter((r) => r.logType === "time").map((r) => ({ id: r.id, name: r.name }))}
      />
      <SectionHeader label={label} action="Ver metas" href="/metas" />
      <MonthFloorRow read={month.ok ? { ok: true, completed: month.data.completed } : { ok: false }} />
      {chip ? (
        <OfflineLink href={`/mapa/viajes/${chip.tripId}`} className="inline-flex min-h-11 items-center text-body text-ink">
          Viaje · {chip.name}
        </OfflineLink>
      ) : null}
      {checkinDateAllowed(now, timeZone, addDays(today, -1)) ? (
        <p className="text-small text-muted">
          Hasta el mediodía puedes marcar ayer.{" "}
          <OfflineLink href="/resumen" className="font-medium text-accent">
            Ir al calendario
          </OfflineLink>
        </p>
      ) : null}
      {shouldShowFirstRunCard({ habitCount: habits.length, stepsLeft: steps.some((step) => !step.done) }) ? (
        <FirstRunCard steps={steps} />
      ) : null}
      {view.rows.length === 0 ? (
        <>
          <QuickStart />
          <p className="flex items-center gap-3 text-small text-muted">
            <Camera size={20} weight="light" className="shrink-0" aria-hidden />
            Los hábitos de gimnasio piden una foto en vivo como prueba.
          </p>
        </>
      ) : (
        <>
          <Card accent className="p-4 pl-[19px]">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-semibold tracking-[-0.02em] text-ink">
                  Tus hábitos de hoy
                </p>
                {/* fixed minimum height: the streak figure (body-size mono) must not make this line taller once a streak starts */}
                <p className="flex min-h-6 flex-wrap items-center gap-1 text-small text-muted">
                  {view.total === 0 ? "Hoy descansan todos" : `${view.doneCount} de ${view.total} hechos`}
                  {view.bestDailyStreak > 0 ? (
                    <>
                      {" "}· racha de
                      <span className="font-mono text-body font-medium text-ink">
                        {view.bestDailyStreak}
                      </span>
                      {view.bestDailyStreak === 1 ? "día" : "días"}
                    </>
                  ) : null}
                </p>
              </div>
              <ProgressRing value={pct} />
            </div>
            <OrderableHabits items={view.rows.map((r) => ({ id: r.id, name: r.name }))}>
              <div className="mt-1 divide-y divide-line">
                {view.rows.map((row) => (
                  <HabitRow
                    key={row.id}
                    row={row}
                    today={today}
                    timeZone={timeZone}
                    checkinId={checkinByHabit.get(row.id) ?? null}
                    group={groupChips.get(row.id)}
                    reading={row.logType === "reading" ? readingFor(row.id) : undefined}
                  />
                ))}
              </div>
            </OrderableHabits>
          </Card>
          {allDone ? (
            <div className="flex items-center justify-center gap-3 py-2">
              <CatAnimation asset="sleep" width={56} />
              <p className="text-body text-muted">Listo por hoy. Descansa.</p>
            </div>
          ) : null}
          <ButtonLink href="/habitos/nuevo" variant="secondary">
            <Plus size={20} weight="light" aria-hidden />
            Nuevo hábito
          </ButtonLink>
          <FirstCheckinCelebration
            totalCheckins={totalCheckins}
            todayCheckins={todayCheckins.length}
            hasPush={hasWebPush || hasDevicePush}
          />
          <DayCompleteWatcher
            today={today}
            done={view.doneCount}
            total={view.total}
            rows={view.rows.map((r) => ({
              id: r.id,
              preset: r.preset,
              hasItems: r.items.length > 0,
              done: r.done,
              icon: r.icon,
              target: r.quantity?.config.unit === "ml" ? r.quantity.config.target : undefined,
              name: r.name,
              unit: r.quantity?.config.unit,
              unitLabel: r.quantity?.config.label,
            }))}
          />
          <CatPreload
            assets={hoyCatAssets(
              view.rows.map((r) => ({ preset: r.preset, hasItems: r.items.length > 0, logType: r.logType, icon: r.icon })),
            )}
          />
        </>
      )}
      <ScheduledHabits habits={waiting} today={today} />
      {archivedCount > 0 ? (
        <OfflineLink href="/habitos/archivados" className="flex min-h-11 items-center justify-center gap-1.5 text-small font-medium text-accent">
          <Archive size={16} weight="light" aria-hidden />
          {archivedCount === 1 ? "Ver 1 hábito archivado" : `Ver ${archivedCount} hábitos archivados`}
        </OfflineLink>
      ) : null}
    </main>
  );
}
