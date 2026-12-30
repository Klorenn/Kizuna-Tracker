import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { useCallback, useRef, useState } from "react";
import { useSession } from "../auth/session";
import { syncHoy } from "../hoy/engine";
import { offlineNow } from "../hoy/online";
import { enqueue } from "../hoy/outbox";
import { readOutbox, writeOutbox } from "../hoy/store";
import type { LogEntry, LogOp, Op } from "../hoy/types";
import { awaitOutcome, type Outcome } from "../offline/outcomes";
import { rowOn, withLog, type DayKind } from "./queued-day";

/** The day a form writes on. */
export type LogTarget = { habitId: string; day: string; zone: string };
export const QUEUED_COPY = "Guardado en el teléfono. Se envía cuando haya conexión.";
const NOT_KEPT = "No pudimos guardar los cambios en este teléfono. Inténtalo de nuevo.";

/** Queues the log (after the check-in when that day has none), then sends it now if there is network. */
export async function submitLog(userId: string, target: LogTarget, entry: LogEntry | null, check: boolean): Promise<Outcome> {
  const { habitId, day, zone } = target;
  const at = new Date().toISOString();
  const id = Crypto.randomUUID();
  let ops: Op[] = readOutbox(userId)?.ops ?? [];
  if (check && !rowOn(userId, habitId, day)?.row.done) ops = enqueue(ops, { kind: "check", habitId, day, zone, op: "check", at });
  if (entry) ops = enqueue(ops, { kind: "log", id, habitId, day, zone, op: "log", entry, at });
  // a full or broken storage must not look like a saved log
  let kept = false;
  // waiting starts before it is queued: with network, Hoy sends it in the same instant
  const outcome = await awaitOutcome(id, async () => {
    kept = writeOutbox({ userId, ops });
    if (kept && !(await offlineNow())) await syncHoy(userId);
  });
  return kept ? outcome : { ok: false, error: NOT_KEPT };
}

const isDay = (key: readonly unknown[], userId: string, habitId: string) =>
  key[0] === userId && ((key[1] === "registro" && key[3] === habitId) || (key[1] === "workout" && key[2] === habitId));

/** The saved copy of that day, with a log that is still on this phone. */
function patchDay(client: QueryClient, userId: string, { habitId, day }: LogTarget, op: Pick<LogOp, "id" | "entry">) {
  for (const kind of ["tiempo", "lectura", "distancia", "visto"] satisfies DayKind[])
    client.setQueryData([userId, "registro", kind, habitId, day], (old: unknown) => (old ? withLog(kind, old, op) : undefined));
  client.setQueryData([userId, "workout", habitId, day], (old: unknown) => (old ? withLog("workout", old, op) : undefined));
}

/** Undoing a day drops its logs: a copy that still shows them must not come back. */
export const forgetDays = (client: QueryClient, userId: string, habitId: string) =>
  client.removeQueries({ predicate: (q) => isDay(q.queryKey, userId, habitId) });

type Done = { check?: boolean; success?: (queued: boolean) => void };

/**
 * The save of every log form: `run(entry, { success })`. With network it answers like any write, refusals included; without
 * it the log is kept, shown at once and sent later. One at a time.
 */
export function useLogSave(target: LogTarget) {
  const client = useQueryClient();
  const userId = useSession().session?.user.id ?? "";
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { habitId, day, zone } = target;
  const run = useCallback(
    async (entry: LogEntry | null, done: Done = {}): Promise<boolean> => {
      if (busy.current) return false;
      busy.current = true;
      setPending(true);
      setError(null);
      const t = { habitId, day, zone };
      try {
        const result = await submitLog(userId, t, entry, done.check === true);
        if (!result.ok) {
          setError(result.error);
          void client.invalidateQueries();
          return false;
        }
        if (entry && result.queued) patchDay(client, userId, t, { id: lastId(userId, t), entry });
        else void client.invalidateQueries();
        done.success?.(result.queued);
        return true;
      } finally {
        busy.current = false;
        setPending(false);
      }
    },
    [client, userId, habitId, day, zone],
  );
  return { run, pending, error, setError };
}

/** The id a sum just queued got: the last one of that day. */
const lastId = (userId: string, t: LogTarget) => (readOutbox(userId)?.ops ?? []).filter((op): op is LogOp => op.kind === "log" && op.habitId === t.habitId && op.day === t.day).at(-1)?.id ?? "";
