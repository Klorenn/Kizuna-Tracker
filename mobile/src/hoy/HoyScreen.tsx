import { TZDate } from "@date-fns/tz";
import NetInfo, { addEventListener } from "@react-native-community/netinfo";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import * as Crypto from "expo-crypto";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { checkinDateAllowed } from "@/domain/checkin-window";
import { addDays, localDate } from "@/domain/dates";
import { monthRowValue } from "@/domain/outings";
import { undoLosesCopy, type TodayRow } from "@/domain/today";
import { isWorkoutTapFlow } from "@/components/habit-row-equal";
import { shouldShowFirstRunCard } from "@/lib/first-day";
import { firstRunSteps } from "@/lib/first-run";
import { logEntryHref } from "@/lib/log-text";
import { useSession } from "../auth/session";
import { Cat } from "../components/Cat";
import { useSaved } from "../data/use-saved";
import { PhosphorIcon } from "../icons/svg";
import { CardioSheet } from "../logs/CardioSheet";
import { QUEUED_CHECKIN } from "../logs/queued-day";
import { TimeSheet } from "../logs/TimeSheet";
import { forgetDays } from "../logs/use-log-save";
import { Backdrop } from "../look/Backdrop";
import { settingsWaiting, subscribeSettings } from "../offline/settings";
import { useOpen } from "../nav/open-path";
import { PomodoroBanner } from "../pomodoro/PomodoroBanner";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, ConfirmSheet, ListCard, ListRow, ProgressRing, SectionHeader, TextButton, Txt, useToast } from "../ui";
import { DayCompleteWatcher, FirstCheckinCelebration } from "./Celebrations";
import { syncHoy } from "./engine";
import { loadExtras } from "./extras";
import { HabitRow, type RowActions } from "./HabitRow";
import { FirstRunCard, OrderableHabits, QuickStart, ScheduledHabits } from "./HoySections";
import { NotificationBell } from "./NotificationBell";
import { hoyLink } from "./online";
import { dropPhoto, enqueue, overlayToday, queuedPhoto } from "./outbox";
import { forgetPhoto, recoverProofPhoto, takeProofPhoto } from "./photo";
import { currentSnapshot } from "./rollover";
import { clearPendingPhoto, dismissRefusal, readOutbox, readPendingPhoto, readRefusals, readSnapshot, subscribeHoy, writeOutbox, writePendingPhoto } from "./store";
import type { HoySnapshot, Op, PhotoOp } from "./types";

const NOTHING_SAVED = "Todavía no hay hábitos en este teléfono. Se guardan cuando haya internet.";
const LOADING = "Cargando tus hábitos…";
const READ_FAILED = "No pudimos cargar tus hábitos.";
const OTHER_DAY = "Estos datos son de otro día";
const OTHER_DAY_EMPTY = "No hay hábitos de hoy en este teléfono. Vuelve con conexión para actualizar.";
const CAMERA_OPEN = "Abriendo la cámara…";

function clock(iso: string, tz: string): string {
  try {
    const d = new TZDate(new Date(iso), tz);
    const p = (n: number) => String(n).padStart(2, "0");
    return `${p(d.getHours())}:${p(d.getMinutes())}`;
  } catch {
    return "";
  }
}

function datosDe(snapshot: HoySnapshot): string {
  const time = clock(snapshot.savedAt, snapshot.timeZone);
  if (!time) return "datos guardados en este teléfono";
  const savedDay = localDate(new Date(snapshot.savedAt), snapshot.timeZone);
  if (savedDay === snapshot.today) return `datos de ${time}`;
  try {
    return `datos de ${format(new TZDate(new Date(snapshot.savedAt), snapshot.timeZone), "d MMM", { locale: es })} · ${time}`;
  } catch {
    return `datos de ${time}`;
  }
}

/** One line, always the same height: a tap must never push the list under the finger. */
function offlineCopy(count: number, saved: string): string {
  if (count === 1) return "Sin conexión · 1 cambio por enviar";
  if (count > 1) return `Sin conexión · ${count} cambios por enviar`;
  return saved ? `Sin conexión · ${saved}` : "Sin conexión";
}

function queue(userId: string, op: Op) {
  const current = readOutbox(userId)?.ops ?? [];
  writeOutbox({ userId, ops: enqueue(current, { ...op, at: new Date().toISOString() }) });
}

function queuePhoto(userId: string, habitId: string, itemId: string | undefined, day: string, zone: string, uri: string) {
  const current = readOutbox(userId)?.ops ?? [];
  const previous = current.find(
    (op): op is PhotoOp => op.kind === "photo" && op.habitId === habitId && (op.itemId ?? "") === (itemId ?? "") && op.day === day,
  );
  const next: PhotoOp = { kind: "photo", habitId, uri, day, zone, op: "check", ...(itemId ? { itemId } : {}) };
  writeOutbox({ userId, ops: enqueue(current, next) });
  if (previous && previous.uri !== uri) void forgetPhoto(previous.uri);
}

function undoPhoto(userId: string, habitId: string, itemId: string | undefined, day: string) {
  const current = readOutbox(userId)?.ops ?? [];
  const { ops, dropped } = dropPhoto(current, habitId, itemId, day);
  if (!dropped) return;
  writeOutbox({ userId, ops });
  void forgetPhoto(dropped.uri);
}

type OpenSheet = { kind: "time"; row: TodayRow } | { kind: "cardio"; row: TodayRow } | { kind: "undo"; row: TodayRow };

/** Hoy. It reads this phone's copy and queues every tap before any network; what surrounds the list comes from `loadExtras`. */
export function HoyScreen() {
  const { colors, radius } = useTheme();
  const open = useOpen();
  const toast = useToast();
  const client = useQueryClient();
  const userId = useSession().session?.user.id ?? null;
  const saved = useSaved(["hoy-extras"], loadExtras);
  const extras = saved.data;
  const [rev, setRev] = useState(0);
  // null until the phone knows: no "sin conexión" flash at start
  const [link, setLink] = useState<boolean | null>(null);
  const online = link === true;
  const [notice, setNotice] = useState<string | null>(null);
  const [takingPhoto, setTakingPhoto] = useState(false);
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [readFailed, setReadFailed] = useState(false);

  useEffect(() => subscribeHoy(() => setRev((n) => n + 1)), []);
  useEffect(() => subscribeSettings(() => setRev((n) => n + 1)), []);
  // midnight can pass with the app open, or asleep: Hoy moves to the new day by itself
  useEffect(() => {
    const again = () => setRev((n) => n + 1);
    const tick = setInterval(again, 30_000);
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") again();
    });
    return () => {
      clearInterval(tick);
      app.remove();
    };
  }, []);
  // the first open of an account: with nothing saved, a failed read must offer a retry, not load forever
  const nothingSaved = userId !== null && readSnapshot(userId) === null;
  useEffect(() => {
    if (!userId || !nothingSaved || !online) return;
    let cancel = false;
    void syncHoy(userId).then((result) => {
      if (!cancel) setReadFailed(result !== "done");
    });
    return () => {
      cancel = true;
    };
  }, [userId, nothingSaved, online]);
  useEffect(() => {
    const apply = (state: { isConnected: boolean | null; isInternetReachable?: boolean | null }) => setLink(hoyLink(state));
    const unsubscribe = addEventListener(apply);
    void NetInfo.fetch().then(apply);
    return unsubscribe;
  }, []);
  useEffect(() => {
    if (!userId) return;
    const pending = readPendingPhoto(userId);
    if (!pending) return;
    let cancel = false;
    if (pending.day !== localDate(new Date(), pending.zone)) {
      clearPendingPhoto();
      return;
    }
    void recoverProofPhoto().then((shot) => {
      if (cancel) return;
      clearPendingPhoto();
      if (!shot) return;
      if ("error" in shot) setNotice(shot.error);
      else queuePhoto(userId, pending.habitId, pending.itemId, pending.day, pending.zone, shot.uri);
    });
    return () => {
      cancel = true;
    };
  }, [userId]);

  const snapshot = useMemo(() => (userId ? currentSnapshot(userId) : null), [userId, rev]);
  const ops = useMemo(() => (userId ? (readOutbox(userId)?.ops ?? []) : []), [userId, rev]);
  const refusals = useMemo(() => (userId ? readRefusals(userId) : []), [userId, rev]);
  const now = new Date();
  const otherDay = Boolean(snapshot && snapshot.today !== localDate(now, snapshot.timeZone));
  const view = useMemo(
    () => (snapshot ? overlayToday(snapshot, otherDay ? [] : ops) : { rows: [] as TodayRow[], doneCount: 0, total: 0, bestDailyStreak: 0 }),
    [snapshot, ops, otherDay],
  );
  const { rows, doneCount, total, bestDailyStreak } = view;
  const locked = otherDay || takingPhoto;

  // the all-time count and the first steps follow today's saved check-ins
  const savedToday = snapshot?.todayCheckins.length ?? 0;
  const counted = useRef(savedToday);
  const refreshExtras = saved.refresh;
  useEffect(() => {
    if (counted.current === savedToday) return;
    counted.current = savedToday;
    void refreshExtras();
  }, [savedToday]); // eslint-disable-line react-hooks/exhaustive-deps

  async function refresh() {
    if (!userId) return;
    setRefreshing(true);
    const [result] = await Promise.all([syncHoy(userId), refreshExtras()]);
    setReadFailed(result !== "done");
    setRefreshing(false);
  }

  /** A tap counts on the day it is made; null when nothing can be marked now. */
  function stamp() {
    if (!userId || !snapshot || locked) return null;
    setNotice(null);
    return { userId, day: localDate(new Date(), snapshot.timeZone), zone: snapshot.timeZone };
  }

  function mark(row: TodayRow, op: "check" | "undo") {
    const when = stamp();
    if (!when) return;
    queue(when.userId, { kind: "check", habitId: row.id, day: when.day, zone: when.zone, op });
    if (op === "undo") forgetDays(client, when.userId, row.id);
  }

  /** Workout: one tap marks the day and opens its log; what is written there is sent after the check. */
  function openWorkout(row: TodayRow) {
    const when = stamp();
    if (!when) return;
    mark(row, "check");
    open(logEntryHref(row.id, "workout", when.day));
  }

  async function takePhoto(row: TodayRow, itemId?: string) {
    const when = stamp();
    if (!when) return;
    setTakingPhoto(true);
    setNotice(CAMERA_OPEN);
    writePendingPhoto({ userId: when.userId, habitId: row.id, day: when.day, zone: when.zone, ...(itemId ? { itemId } : {}) });
    try {
      const shot = await takeProofPhoto();
      clearPendingPhoto();
      setNotice(shot && "error" in shot ? shot.error : null);
      if (shot && !("error" in shot)) queuePhoto(when.userId, row.id, itemId, when.day, when.zone, shot.uri);
    } finally {
      setTakingPhoto(false);
    }
  }

  const actions: RowActions = {
    toggle: (row) => {
      if (locked) return;
      if (!row.done && isWorkoutTapFlow(row)) openWorkout(row);
      else if (row.done && undoLosesCopy(row)) setSheet({ kind: "undo", row });
      else mark(row, row.done ? "undo" : "check");
    },
    item: (row, itemId, checked) => {
      const when = stamp();
      if (when) queue(when.userId, { kind: "item", habitId: row.id, itemId, day: when.day, zone: when.zone, op: checked ? "undo" : "check" });
    },
    photo: (row, itemId) => void takePhoto(row, itemId),
    dropPhoto: (row, itemId) => {
      const when = stamp();
      if (when) undoPhoto(when.userId, row.id, itemId, when.day);
    },
    add: (row, amount) => {
      const when = stamp();
      if (when) queue(when.userId, { kind: "quantity", entryId: Crypto.randomUUID(), habitId: row.id, amount, day: when.day, zone: when.zone, op: "add" });
    },
    remove: (row, entryId) => {
      const when = stamp();
      const entry = row.quantity?.entries.find((e) => e.id === entryId);
      if (when && entry) queue(when.userId, { kind: "quantity", entryId, habitId: row.id, amount: entry.amount, day: when.day, zone: when.zone, op: "remove" });
    },
    open,
    addTime: (row) => setSheet({ kind: "time", row }),
    addCardio: (row) => setSheet({ kind: "cardio", row }),
    addLog: (row) => {
      if (snapshot && row.logType !== "none" && row.logType !== "quantity") open(logEntryHref(row.id, row.logType, snapshot.today));
    },
  };
  // the rows keep one set of handlers; each call runs the ones of the last render
  const latest = useRef(actions);
  latest.current = actions;
  const [act] = useState<RowActions>(() => {
    const call = <K extends keyof RowActions>(key: K) => ((...args: unknown[]) => (latest.current[key] as (...a: unknown[]) => void)(...args)) as RowActions[K];
    return { toggle: call("toggle"), item: call("item"), photo: call("photo"), dropPhoto: call("dropPhoto"), add: call("add"), remove: call("remove"), open: call("open"), addTime: call("addTime"), addCardio: call("addCardio"), addLog: call("addLog") };
  });

  const today = snapshot?.today ?? "";
  const target = sheet && snapshot ? { habitId: sheet.row.id, day: snapshot.today, zone: snapshot.timeZone } : null;
  const steps = extras ? firstRunSteps({ hasHabit: rows.length > 0, hasFriend: extras.hasFriend, hasPush: extras.hasPush }) : [];
  const dateLabel = format(snapshot ? new TZDate(now, snapshot.timeZone) : now, "EEE d MMM", { locale: es });
  const month = extras && extras.month !== null ? monthRowValue({ ok: true, completed: extras.month }) : null;

  return (
    <View testID="hoy-screen" style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop under="statusBar" />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ gap: 16, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} colors={[colors.accent]} progressBackgroundColor={colors.surface} />}
      >
        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
          <Txt v="display" accessibilityRole="header" style={{ fontSize: 44, lineHeight: 48, letterSpacing: -0.88 }}>Hoy</Txt>
          <NotificationBell />
        </View>
        {otherDay ? <Txt v="small" color="muted">{OTHER_DAY}</Txt> : null}
        {link === false ? <Txt v="small" color="muted" numberOfLines={1}>{offlineCopy(ops.length + (userId ? settingsWaiting(userId) : 0), snapshot && !otherDay ? datosDe(snapshot) : "")}</Txt> : null}
        {notice ? (
          <View accessibilityLiveRegion="polite" style={{ padding: 12, borderRadius: radius.md, backgroundColor: colors.alertSoft }}><Txt v="smallMedium" color="alertText">{notice}</Txt></View>
        ) : null}
        {refusals.map((r) => (
          <View key={r.id} accessibilityRole="alert" style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: colors.alertSoft }}>
            <Txt v="smallMedium" color="alertText" style={{ flex: 1 }}>{`${r.name}: no se guardó. ${r.reason}`}</Txt>
            <Pressable accessibilityRole="button" accessibilityLabel={`Entendido: ${r.name}`} hitSlop={12} onPress={() => userId && dismissRefusal(userId, r.id)}>
              <Txt v="smallMedium" color="alertText">Entendido</Txt>
            </Pressable>
          </View>
        ))}
        {rows.length > 0 && snapshot ? (
          <>
            <Card bar={colors.accent} style={{ paddingTop: 16, paddingBottom: 4, paddingLeft: 19, paddingRight: 16 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 4 }}>
                <View style={{ flex: 1 }}>
                  <Txt v="subtitle">Tus hábitos de hoy</Txt>
                  <Txt v="small" color="muted">
                    {total === 0 ? "Hoy descansan todos" : `${doneCount} de ${total} hechos`}
                    {bestDailyStreak > 0 ? <>{" · racha de "}<Txt v="mono" style={{ fontSize: 13 }}>{bestDailyStreak}</Txt>{bestDailyStreak === 1 ? " día" : " días"}</> : null}
                  </Txt>
                </View>
                <ProgressRing value={total === 0 ? 0 : (doneCount / total) * 100} size={44} />
              </View>
              <OrderableHabits items={rows.map((r) => ({ id: r.id, name: r.name }))}>
                {rows.map((row, index) => (
                  <View key={row.id} style={index > 0 ? { borderTopWidth: 1, borderTopColor: colors.line } : null}>
                    <HabitRow
                      row={row}
                      timeZone={snapshot.timeZone}
                      locked={locked}
                      checkinId={snapshot.todayCheckins.find((c) => c.habit_id === row.id)?.id ?? (row.done ? QUEUED_CHECKIN : null)}
                      photoQueued={queuedPhoto(ops, row.id, undefined, today) !== null}
                      queuedSteps={row.items.filter((i) => queuedPhoto(ops, row.id, i.id, today)).map((i) => i.id)}
                      queuedSums={ops.flatMap((op) => (op.kind === "quantity" && op.op === "add" && op.habitId === row.id && op.day === today ? [op.entryId] : []))}
                      group={extras?.groups[row.id] ?? null}
                      act={act}
                    />
                  </View>
                ))}
              </OrderableHabits>
            </Card>
            {total > 0 && doneCount === total ? (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, paddingVertical: 8 }}>
                <Cat accent={colors.cat} size={56} asset="sleep" />
                <Txt color="muted">Listo por hoy. Descansa.</Txt>
              </View>
            ) : null}
            <Button label="Nuevo hábito" icon="plus" variant="secondary" onPress={() => open("/habitos/nuevo")} />
          </>
        ) : snapshot && !otherDay ? (
          <QuickStart />
        ) : (
          <View style={{ gap: 8 }}>
            <Txt color="muted">{otherDay ? OTHER_DAY_EMPTY : link === false ? NOTHING_SAVED : readFailed ? READ_FAILED : LOADING}</Txt>
            {!snapshot && online && readFailed ? <Button label="Reintentar" small onPress={() => void refresh()} /> : null}
          </View>
        )}
        {snapshot && !otherDay ? (
          <>
            <FirstCheckinCelebration totalCheckins={extras?.totalCheckins ?? null} todayCheckins={savedToday} />
            <DayCompleteWatcher today={today} done={doneCount} total={total} rows={rows} />
          </>
        ) : null}
        {extras && shouldShowFirstRunCard({ habitCount: rows.length, stepsLeft: steps.some((s) => !s.done) }) ? <FirstRunCard steps={steps} /> : null}
        {extras && snapshot ? <ScheduledHabits habits={extras.scheduled} today={today} /> : null}
        <SectionHeader label={`Hoy · ${dateLabel}`} action="Ver metas" onAction={() => open("/metas")} />
        <ListCard>
          <ListRow icon="map-trifold" label="Este mes" value={month ?? undefined} mono chevron onPress={() => open("/mapa")} />
        </ListCard>
        {extras?.trip ? <TextButton label={`Viaje · ${extras.trip.name}`} color="ink" onPress={() => open(`/mapa/viajes/${extras.trip!.tripId}`)} /> : null}
        {snapshot && checkinDateAllowed(now, snapshot.timeZone, addDays(localDate(now, snapshot.timeZone), -1)) ? (
          <View>
            <Txt v="small" color="muted">Hasta el mediodía puedes marcar ayer.</Txt>
            <TextButton label="Ir al calendario" onPress={() => open("/resumen")} />
          </View>
        ) : null}
        {userId && snapshot ? <PomodoroBanner userId={userId} timeZone={snapshot.timeZone} habits={rows.filter((r) => r.logType === "time").map((r) => ({ id: r.id, name: r.name }))} /> : null}
        {extras && extras.archivedCount > 0 ? (
          <Pressable accessibilityRole="button" onPress={() => open("/habitos/archivados")} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
            <PhosphorIcon name="archive" size={16} color={colors.accent} />
            <Txt v="smallMedium" color="accent">{extras.archivedCount === 1 ? "Ver 1 hábito archivado" : `Ver ${extras.archivedCount} hábitos archivados`}</Txt>
          </Pressable>
        ) : null}
      </ScrollView>
      {sheet?.kind === "time" && target ? <TimeSheet open target={target} mode={{ kind: "add", habitId: sheet.row.id }} preset={sheet.row.preset} onClose={() => setSheet(null)} onSaved={toast} /> : null}
      {sheet?.kind === "cardio" && target ? <CardioSheet open target={target} mode={{ kind: "add", checkinId: QUEUED_CHECKIN }} defaultKind={sheet.row.preset === "walk" ? "walk" : "run"} onClose={() => setSheet(null)} onSaved={toast} /> : null}
      <ConfirmSheet
        open={sheet?.kind === "undo"}
        title="¿Deshacer el hábito de hoy?"
        body={sheet ? (undoLosesCopy(sheet.row) ?? undefined) : undefined}
        confirm="Deshacer"
        onClose={() => setSheet(null)}
        onConfirm={() => {
          if (sheet) mark(sheet.row, "undo");
          setSheet(null);
        }}
      />
    </View>
  );
}
