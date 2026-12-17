"use client";

import { Camera } from "@phosphor-icons/react";
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { HabitRow, type RowReading } from "@/components/HabitRow";
import { OrderableHabits } from "@/components/OrderableHabits";
import { QuickStart } from "@/components/QuickStart";
import { Card } from "@/components/ui/Card";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { pendingPhotoCopy, pendingSyncCopy } from "@/lib/offline-copy";
import { itemQueue, parseItemQueue, ITEM_QUEUE_KEY } from "@/lib/item-queue";
import { isOffline, localDay, offlineQueue, parseQueue, OFFLINE_QUEUE_KEY } from "@/lib/offline-queue";
import { photoPendingQueue } from "@/lib/photo-pending-queue";
import { QUANTITY_QUEUE_KEY, type PendingSum } from "@/lib/quantity-queue";
import {
  hydrateTodaySnapshot,
  readTodaySnapshot,
  snapshotAgeLabel,
  snapshotHabitToRow,
  writeTodaySnapshot,
  type TodaySnapshotHabit,
  type TodaySnapshotInput,
} from "@/lib/today-snapshot";

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Pending quantity taps: storage (other tabs) + same-tab event from the queue write. */
function subscribePendingSums(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("kizuna:quantity-queue", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("kizuna:quantity-queue", onChange);
  };
}

function readPendingSums(): PendingSum[] {
  try {
    const raw = window.localStorage.getItem(QUANTITY_QUEUE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is PendingSum =>
        !!x &&
        typeof x === "object" &&
        typeof (x as PendingSum).entryId === "string" &&
        typeof (x as PendingSum).habitId === "string" &&
        typeof (x as PendingSum).amount === "number" &&
        (x as PendingSum).amount > 0,
    );
  } catch {
    return [];
  }
}

function readCheckinQueue() {
  try {
    return parseQueue(window.localStorage.getItem(OFFLINE_QUEUE_KEY));
  } catch {
    return parseQueue(null);
  }
}

function readItemQueue() {
  try {
    return parseItemQueue(window.localStorage.getItem(ITEM_QUEUE_KEY));
  } catch {
    return parseItemQueue(null);
  }
}

type LiveState = {
  habits: TodaySnapshotHabit[];
  doneCount: number;
  total: number;
  bestDailyStreak: number;
  today: string;
  timeZone: string;
  banner: string | null;
  otherDay: boolean;
};

/**
 * Captures a typed Hoy snapshot while online. Offline, prefers that snapshot for the same local
 * day (banner «Datos de …») over stale HTML; another day → clear banner + message.
 */
export function TodayOfflineSection({
  payload,
  groups,
  readings,
  children,
}: {
  payload: TodaySnapshotInput;
  groups?: Record<string, { name: string; color: string }>;
  readings?: Record<string, RowReading>;
  /** Blocks under the habit card when there are rows (nuevo hábito, celebration, …). */
  children?: ReactNode;
}) {
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const waiting = useSyncExternalStore(offlineQueue.subscribe, offlineQueue.get, offlineQueue.serverSnapshot);
  const waitingItems = useSyncExternalStore(itemQueue.subscribe, itemQueue.get, itemQueue.serverSnapshot);
  const waitingPhotos = useSyncExternalStore(
    photoPendingQueue.subscribe,
    photoPendingQueue.get,
    photoPendingQueue.serverSnapshot,
  );
  // number snapshot (stable) — a fresh array each read would loop React
  const pendingSumCount = useSyncExternalStore(
    subscribePendingSums,
    () => readPendingSums().length,
    () => 0,
  );
  const [offline, setOffline] = useState<LiveState | null>(null);

  useEffect(() => {
    if (!isOffline()) {
      writeTodaySnapshot({ ...payload, savedAt: new Date().toISOString() });
      setOffline(null);
      return;
    }
    const snap = readTodaySnapshot();
    if (!snap) {
      setOffline(null);
      return;
    }
    const device = localDay();
    const hydrated = hydrateTodaySnapshot(snap, {
      deviceDay: device,
      queue: readCheckinQueue(),
      pendingSums: readPendingSums(),
      itemQueue: readItemQueue(),
      photoPending: photoPendingQueue.get(),
    });
    if (!hydrated.sameDay) {
      setOffline({
        habits: snap.habits,
        doneCount: snap.doneCount,
        total: snap.total,
        bestDailyStreak: snap.bestDailyStreak,
        today: snap.localDay,
        timeZone: snap.timeZone,
        banner: "Estos datos son de otro día",
        otherDay: true,
      });
      return;
    }
    setOffline({
      habits: snap.habits,
      doneCount: hydrated.doneCount,
      total: hydrated.total,
      bestDailyStreak: snap.bestDailyStreak,
      today: snap.localDay,
      timeZone: snap.timeZone,
      banner: snapshotAgeLabel(snap.savedAt),
      otherDay: false,
    });
  }, [payload, online, waiting, waitingItems, waitingPhotos, pendingSumCount]);

  const live: LiveState = offline ?? {
    habits: payload.habits,
    doneCount: payload.doneCount,
    total: payload.total,
    bestDailyStreak: payload.bestDailyStreak,
    today: payload.localDay,
    timeZone: payload.timeZone,
    banner: null,
    otherDay: false,
  };

  const display = useMemo(() => {
    if (!offline || offline.otherDay) return live;
    const hydrated = hydrateTodaySnapshot(
      {
        savedAt: "",
        localDay: offline.today,
        timeZone: offline.timeZone,
        habits: offline.habits,
        doneCount: offline.doneCount,
        total: offline.total,
        bestDailyStreak: offline.bestDailyStreak,
      },
      {
        deviceDay: offline.today,
        queue: waiting,
        pendingSums: typeof window === "undefined" ? [] : readPendingSums(),
        itemQueue: waitingItems,
        photoPending: waitingPhotos,
      },
    );
    return { ...offline, doneCount: hydrated.doneCount, total: hydrated.total };
  }, [offline, live, waiting, waitingItems, waitingPhotos, pendingSumCount]);

  const rows = display.habits;
  const pct = display.total === 0 ? 0 : (display.doneCount / display.total) * 100;
  const queueNotice = pendingSyncCopy(waiting.length + waitingItems.length + pendingSumCount);
  const photoNotice = pendingPhotoCopy(waitingPhotos.filter((p) => p.day === display.today).length);

  return (
    <>
      {display.banner ? (
        <p role="status" className="text-small text-muted">
          {display.banner}
        </p>
      ) : null}
      {queueNotice ? (
        <p role="status" className="text-small text-muted">
          {queueNotice}
        </p>
      ) : null}
      {photoNotice ? (
        <p role="status" className="text-small text-muted">
          {photoNotice}
        </p>
      ) : null}
      {rows.length === 0 ? (
        display.otherDay ? (
          <p className="text-body text-muted">
            No hay hábitos de hoy en este dispositivo. Vuelve con conexión para actualizar.
          </p>
        ) : (
          <>
            <QuickStart />
            <p className="flex items-center gap-3 text-small text-muted">
              <Camera size={20} weight="light" className="shrink-0" aria-hidden />
              Los hábitos de gimnasio piden una foto en vivo como prueba.
            </p>
          </>
        )
      ) : (
        <>
          <Card accent className="p-4 pl-[19px]">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-semibold tracking-[-0.02em] text-ink">Tus hábitos de hoy</p>
                <p className="flex min-h-6 flex-wrap items-center gap-1 text-small text-muted">
                  {display.total === 0 ? "Hoy descansan todos" : `${display.doneCount} de ${display.total} hechos`}
                  {display.bestDailyStreak > 0 ? (
                    <>
                      {" "}
                      · racha de
                      <span className="font-mono text-body font-medium text-ink">{display.bestDailyStreak}</span>
                      {display.bestDailyStreak === 1 ? "día" : "días"}
                    </>
                  ) : null}
                </p>
              </div>
              <ProgressRing value={pct} />
            </div>
            <OrderableHabits items={rows.map((r) => ({ id: r.id, name: r.name }))}>
              <div className="mt-1 divide-y divide-line">
                {rows.map((habit) => {
                  const row = snapshotHabitToRow(habit);
                  return (
                    <HabitRow
                      key={habit.id}
                      row={row}
                      today={display.today}
                      timeZone={display.timeZone}
                      checkinId={habit.checkinId}
                      group={groups?.[habit.id]}
                      reading={row.logType === "reading" ? readings?.[habit.id] : undefined}
                    />
                  );
                })}
              </div>
            </OrderableHabits>
          </Card>
          {children}
        </>
      )}
    </>
  );
}
