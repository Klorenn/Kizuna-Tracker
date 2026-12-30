import { toSetsPayload } from "@/domain/logs";
import { cardioFields, cardioMessageFor, checkCardio, type CardioInput } from "@/lib/cardio-copy";
import { readingArgs, readingMessageFor } from "@/lib/reading-copy";
import { TIME_ERRORS, timeMessageFor } from "@/lib/time-copy";
import { watchArgs, watchMessageFor } from "@/lib/watch-copy";
import { workoutMessageFor } from "@/lib/workout-copy";
import type { Client, RpcReply } from "./send";
import type { LogEntry, LogOp } from "./types";

type DbError = { message?: string; code?: string };
export const NO_DAY = "Ese día no tiene check-in.";

/** The database refused it (its own exceptions, bad values, constraints): trying again changes nothing. */
const REFUSED = /^(P0001|22|23|42|PGRST2)/;

function reply(error: DbError | null, copy: (raw: string | undefined) => string, gone?: RegExp): RpcReply {
  if (!error) return { ok: true };
  const raw = error.message ?? "";
  if (gone?.test(raw)) return { ok: true };
  if (/not_authenticated|jwt/i.test(raw)) return { ok: false, error: "not_authenticated" };
  if (REFUSED.test(error.code ?? "")) return { ok: false, error: copy(raw), final: true };
  return { ok: false, error: raw, retry: true };
}

const sameOuting = (a: CardioInput, b: CardioInput) => a.kind === b.kind && a.distanceM === b.distanceM && a.durationS === b.durationS;

/**
 * Saves the detail of a day on its check-in, whichever day it is by now. Everything here is safe to repeat: single values
 * replace, and a sum first stores (`remember`) what the server had, so a retry after a lost answer knows it already landed.
 */
export async function sendLog(client: Client, userId: string, op: LogOp, remember: (entry: LogEntry) => void): Promise<RpcReply> {
  const { entry } = op;
  const found = await client.from("checkins").select("id").eq("habit_id", op.habitId).eq("user_id", userId).eq("local_date", op.day).maybeSingle();
  if (found.error) return reply(found.error, () => NO_DAY);
  if (!found.data) return { ok: false, error: NO_DAY, final: true };
  const id = found.data.id;

  switch (entry.type) {
    case "time-add": {
      const now = await client.from("time_entries").select("minutes,topic").eq("checkin_id", id).maybeSingle();
      if (now.error) return reply(now.error, timeMessageFor);
      const minutes = now.data?.minutes ?? 0;
      if (entry.base !== undefined && minutes >= entry.base + entry.minutes) return { ok: true };
      const total = minutes + entry.minutes;
      if (total > 1440) return { ok: false, error: TIME_ERRORS.minutes_over_day, final: true };
      remember({ ...entry, base: minutes });
      const { error } = await client.rpc("set_time_entry", { p_checkin_id: id, p_minutes: total, p_topic: (entry.topic ?? now.data?.topic ?? null) as string });
      return reply(error, timeMessageFor);
    }
    case "time": {
      const { error } = await client.rpc("set_time_entry", { p_checkin_id: id, p_minutes: entry.minutes, p_topic: entry.topic as string });
      return reply(error, timeMessageFor);
    }
    case "reading":
      return reply((await client.rpc("save_reading_entry", readingArgs(id, entry.input))).error, readingMessageFor);
    case "watch":
      return reply((await client.rpc("save_watch_entry", watchArgs(id, entry.input))).error, watchMessageFor);
    case "workout": {
      const { draft, place } = entry;
      const save = async (routineId: string | null) =>
        (
          await client.rpc("save_workout", {
            p_checkin_id: id,
            p_day_types: draft.dayTypes,
            p_sets: toSetsPayload(draft),
            p_venue: place.venue,
            ...(place.here ? { p_lat: place.here.lat, p_lng: place.here.lng } : {}),
            ...(routineId ? { p_routine_id: routineId } : {}),
          })
        ).error;
      let error = await save(entry.routineId);
      // the routine was deleted meanwhile: the workout is what matters
      if (error?.message.includes("routine_not_found")) error = await save(null);
      return reply(error, (message) => workoutMessageFor({ message }));
    }
    case "cardio-add": {
      const rows = await client.from("cardio_entries").select("id,kind,distance_m,duration_s").eq("checkin_id", id);
      if (rows.error) return reply(rows.error, cardioMessageFor);
      const { known } = entry;
      const landed = known && rows.data.some((r) => !known.includes(r.id) && sameOuting(entry.input, { ...entry.input, kind: r.kind as CardioInput["kind"], distanceM: r.distance_m, durationS: r.duration_s }));
      if (landed) return { ok: true };
      const valid = checkCardio(entry.input);
      if (!valid.ok) return { ok: false, error: valid.error, final: true };
      remember({ ...entry, known: rows.data.map((r) => r.id) });
      return reply((await client.rpc("add_cardio_entry", { p_checkin_id: id, ...cardioFields(entry.input, valid.note) })).error, cardioMessageFor);
    }
    case "cardio": {
      const valid = checkCardio(entry.input);
      if (!valid.ok) return { ok: false, error: valid.error, final: true };
      return reply((await client.rpc("update_cardio_entry", { p_entry_id: entry.entryId, ...cardioFields(entry.input, valid.note) })).error, cardioMessageFor);
    }
    case "cardio-clear":
      return reply((await client.rpc("delete_cardio_entry", { p_entry_id: entry.entryId })).error, cardioMessageFor, /entry_not_found/);
    case "clear": {
      const call = { time: "delete_time_entry", reading: "delete_reading_entry", watch: "delete_watch_entry", workout: "delete_workout" } as const;
      const copy = { time: timeMessageFor, reading: readingMessageFor, watch: watchMessageFor, workout: (m: string | undefined) => workoutMessageFor({ message: m }) };
      return reply((await client.rpc(call[entry.what], { p_checkin_id: id })).error, copy[entry.what], /entry_not_found|workout_not_found/);
    }
  }
}
