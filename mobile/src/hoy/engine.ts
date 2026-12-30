import { flush, type FlushResult } from "./flush";
import { loadHoy } from "./load";
import { hoyGeneration, readOutbox, writeSnapshot } from "./store";
import type { HoySnapshot } from "./types";

/** `done`: the queue is empty and Hoy is fresh. `pending`: something is still queued. `failed`: sent, but Hoy could not be read. */
export type SyncResult = "done" | "pending" | "failed";
export type SyncDeps = { flush?: (userId: string) => Promise<FlushResult>; load?: (userId: string) => Promise<HoySnapshot | null> };

/** Taps that arrive during a pass get their own one; the cap only stops a loop that never settles. */
const MAX_PASSES = 5;

const flights = new Map<string, Promise<SyncResult>>();

async function pass(userId: string, deps: Required<SyncDeps>): Promise<SyncResult> {
  const gen = hoyGeneration();
  const queued = () => readOutbox(userId)?.ops.length ?? 0;
  for (let i = 0; i < MAX_PASSES; i += 1) {
    const before = readOutbox(userId)?.ops;
    const { finished } = await deps.flush(userId);
    if (gen !== hoyGeneration()) return "failed";
    if (!finished) {
      // new taps landed while sending: go again. The same head op still there means the network or the session stopped it.
      const head = readOutbox(userId)?.ops[0];
      if (head && !head.tried && before?.length) continue;
      return "pending";
    }
    const next = await deps.load(userId);
    if (gen !== hoyGeneration()) return "failed";
    if (!next) return "failed";
    // a tap sent by nobody yet is painted over this copy, so writing it is safe
    writeSnapshot(next);
    if (queued() === 0) return "done";
  }
  return "pending";
}

/** The one sync of Hoy, for the screen and for the background task: sends the queue, then reads Hoy again. */
export function syncHoy(userId: string, deps: SyncDeps = {}): Promise<SyncResult> {
  const running = flights.get(userId);
  if (running) return running;
  const flight = pass(userId, { flush: deps.flush ?? flush, load: deps.load ?? loadHoy })
    .catch((): SyncResult => ((readOutbox(userId)?.ops.length ?? 0) > 0 ? "pending" : "failed"))
    .finally(() => flights.delete(userId));
  flights.set(userId, flight);
  return flight;
}
