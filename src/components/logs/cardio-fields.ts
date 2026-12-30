import {
  CARDIO_KIND_LABEL,
  CARDIO_QUESTION,
  formatDistance,
  formatPace,
  paceSeconds,
  speedKmh,
  type CardioKind,
} from "@/domain/cardio";
import { formatHms } from "@/domain/time";
import type { CardioInput } from "@/lib/cardio-copy";

/** Modes, titles and texts of the outing form and row. Pure: shared by the web and the native app. */
export type CardioSheetMode =
  | { kind: "checkin" }
  | { kind: "add"; checkinId: string }
  | { kind: "edit"; entryId: string; entry: CardioInput };

export type CardioRowEntry = CardioInput & { id: string };

export const EFFORTS = [1, 2, 3, 4, 5] as const;
export const MAX_CARDIO_PER_DAY = 10;

export function cardioTitle(mode: CardioSheetMode, kind: CardioKind): string {
  return mode.kind === "edit" ? "Editar salida" : CARDIO_QUESTION[kind];
}

/** Distance as the field shows it: metres for swimming, kilometres (comma) otherwise. */
export function distanceText(m: number, kind: CardioKind): string {
  return kind === "swim" ? String(m) : String(m / 1000).replace(".", ",");
}

export function hmsParts(total: number): [string, string, string] {
  return [String(Math.floor(total / 3600)), String(Math.floor((total % 3600) / 60)), String(total % 60)];
}

/** Pace and speed under the time fields. */
export function paceText(kind: CardioKind, distanceM: number | null, durationS: number | null): string {
  if (distanceM === null || durationS === null || kind === "swim") return "—";
  return `${formatPace(paceSeconds(distanceM, durationS))} · ${speedKmh(distanceM, durationS).toFixed(1).replace(".", ",")} km/h`;
}

export function cardioRowText(e: Pick<CardioRowEntry, "kind" | "distanceM" | "durationS">): string {
  const parts = [CARDIO_KIND_LABEL[e.kind], formatDistance(e.distanceM, e.kind), formatHms(e.durationS)];
  if (e.kind !== "swim") parts.push(formatPace(paceSeconds(e.distanceM, e.durationS)));
  return parts.join(" · ");
}

export function cardioRowDetail(e: Pick<CardioRowEntry, "effort" | "note">): string {
  return [e.effort !== null ? `Esfuerzo ${e.effort} de 5` : null, e.note].filter(Boolean).join(" · ");
}
