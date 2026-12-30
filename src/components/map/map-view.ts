import { mapMarks, type MapMark } from "@/domain/map-marks";
import { bondStat, distinctPlaces } from "@/domain/outing-memory";
import { monthLabel, monthStartOf, planLine, upcomingMonthStarts, visitCounts, visitLabel, type PlacePick } from "@/domain/outings";
import type { LocalDate } from "@/domain/types";
import type { MapPayload, MapPinView, MonthPayload, OutingView } from "@/lib/outings-data";

/** What the map screens show, worked out from the month and the map. Shared by the web and the app. */
export type PlaceCardData = {
  id: string;
  title: string;
  address: string | null;
  lat: number;
  lng: number;
  when: string;
  photo: string | null;
  owner: boolean;
  canPhoto: boolean;
  memory: boolean;
  placeName: string;
  placeKey?: string;
  placeDetail?: string | null;
  startsOn: LocalDate;
  endsOn: LocalDate;
  note: string | null;
  rememberedOn: string;
  today: LocalDate;
};

export function dayText(day: LocalDate): string {
  const n = Number(day.slice(8, 10));
  return `${n} de ${monthLabel(day).toLowerCase()}`;
}

export function rangeText(startsOn: LocalDate, endsOn: LocalDate): string {
  return startsOn === endsOn ? dayText(startsOn) : `${dayText(startsOn)} – ${dayText(endsOn)}`;
}

/** The outing's place, with who goes along. */
export function outingLine(outing: OutingView): string {
  return planLine(outing.placeName, outing.companionName && outing.inviteStatus !== null ? outing.companionName : outing.guestName);
}

/** One line per visited place ("Valdivia · 2 veces") with the id of its first pin. */
export function placeLabels(pins: MapPinView[]): { id: string; label: string }[] {
  const keyed = pins.flatMap((pin) => (pin.placeKey ? [{ id: pin.id, placeKey: pin.placeKey, placeName: pin.placeName }] : []));
  const counts = visitCounts(keyed);
  const seen = new Set<string>();
  const labels: { id: string; label: string }[] = [];
  for (const pin of keyed) {
    if (seen.has(pin.placeKey)) continue;
    seen.add(pin.placeKey);
    const row = counts.get(pin.placeKey);
    if (!row || row.times < 1) continue;
    labels.push({ id: pin.id, label: visitLabel(row.placeName, row.times) });
  }
  return labels;
}

export function bondLines(pins: MapPinView[]): string[] {
  const byCompanion = new Map<string, { name: string; rows: { placeKey: string; status: "went"; companionId: string }[] }>();
  for (const pin of pins) {
    if (!pin.placeKey || !pin.companionId || !pin.companionName) continue;
    const group = byCompanion.get(pin.companionId) ?? { name: pin.companionName, rows: [] };
    group.rows.push({ placeKey: pin.placeKey, status: "went", companionId: pin.companionId });
    byCompanion.set(pin.companionId, group);
  }
  const lines: string[] = [];
  for (const [companionId, group] of byCompanion) {
    const line = bondStat(group.name, distinctPlaces(group.rows, companionId));
    if (line) lines.push(line);
  }
  return lines;
}

/** The person's own outings, the ones a trip can take as stops. */
export function ownOutings(month: MonthPayload, map: MapPayload): { id: string; placeName: string }[] {
  const own = new Map<string, string>();
  for (const outing of month.outings) if (outing.isOwner) own.set(outing.id, outing.placeName);
  for (const pin of [...map.pins, ...map.plans]) if (pin.isOwner) own.set(pin.id, pin.placeName);
  return [...own].map(([id, placeName]) => ({ id, placeName }));
}

/** Every outing whose photo this person may see. */
export function photoIds(month: MonthPayload, map: MapPayload): string[] {
  return [
    ...map.pins.map((pin) => pin.id),
    ...map.plans.map((plan) => plan.id),
    ...map.upcoming.map((plan) => plan.id),
    ...month.outings.filter((outing) => outing.isOwner || outing.inviteStatus === "accepted").map((outing) => outing.id),
  ];
}

export function boardMarks(month: MonthPayload, map: MapPayload): MapMark[] {
  return mapMarks({
    visited: map.pins.map((pin) => ({ id: pin.id, lat: pin.lat, lng: pin.lng, title: pin.placeName, address: pin.placeDetail ?? null })),
    planned: [
      ...map.plans.map((plan) => ({ id: plan.id, lat: plan.lat, lng: plan.lng, title: plan.placeName })),
      ...month.outings
        .filter((outing) => outing.status === "planned")
        .map((outing) => ({ id: outing.id, lat: outing.lat, lng: outing.lng, title: outing.placeName })),
      ...map.upcoming.map((plan) => ({ id: plan.id, lat: plan.lat, lng: plan.lng, title: plan.placeName })),
    ],
  });
}

/** What opens when a pin is tapped, by outing id. */
export function placeCards(month: MonthPayload, map: MapPayload, today: LocalDate, photoOf: (id: string) => string | null): Record<string, PlaceCardData> {
  const cards: Record<string, PlaceCardData> = {};
  for (const pin of map.pins) {
    cards[pin.id] = {
      id: pin.id,
      title: pin.placeName,
      address: pin.placeDetail ?? null,
      lat: pin.lat,
      lng: pin.lng,
      when: pin.wentOn ? `${dayText(pin.wentOn)} de ${pin.wentOn.slice(0, 4)}` : "Sin fecha",
      photo: photoOf(pin.id),
      owner: pin.isOwner !== false,
      canPhoto: true,
      memory: true,
      placeName: pin.placeName,
      placeKey: pin.placeKey,
      placeDetail: pin.placeDetail,
      startsOn: pin.wentOn ?? today,
      endsOn: pin.wentOn ?? today,
      note: pin.note ?? null,
      rememberedOn: pin.wentOn ?? "",
      today,
    };
  }
  for (const outing of month.outings) {
    if (cards[outing.id]) continue;
    cards[outing.id] = {
      id: outing.id,
      title: outingLine(outing),
      address: outing.placeDetail,
      lat: outing.lat,
      lng: outing.lng,
      when: rangeText(outing.startsOn, outing.endsOn),
      photo: photoOf(outing.id),
      owner: outing.isOwner,
      canPhoto: outing.isOwner || outing.inviteStatus === "accepted",
      memory: outing.status === "went",
      placeName: outing.placeName,
      placeKey: outing.placeKey,
      placeDetail: outing.placeDetail,
      startsOn: outing.startsOn,
      endsOn: outing.endsOn,
      note: outing.note,
      rememberedOn: outing.wentOn ?? "",
      today,
    };
  }
  for (const plan of [...map.plans, ...map.upcoming]) {
    if (cards[plan.id]) continue;
    const startsOn = plan.startsOn ?? today;
    const endsOn = plan.endsOn ?? startsOn;
    cards[plan.id] = {
      id: plan.id,
      title: plan.placeName,
      address: plan.placeDetail ?? null,
      lat: plan.lat,
      lng: plan.lng,
      when: plan.startsOn && plan.endsOn ? rangeText(plan.startsOn, plan.endsOn) : "Planeado",
      photo: photoOf(plan.id),
      owner: plan.isOwner !== false,
      canPhoto: plan.isOwner !== false,
      memory: false,
      placeName: plan.placeName,
      placeKey: plan.placeKey,
      placeDetail: plan.placeDetail,
      startsOn,
      endsOn,
      note: plan.note ?? null,
      rememberedOn: "",
      today,
    };
  }
  return cards;
}

export function asPlace(row: PlaceCardData): PlacePick | null {
  if (!row.placeKey) return null;
  return { name: row.placeName, detail: row.placeDetail ?? null, placeKey: row.placeKey, lat: row.lat, lng: row.lng };
}

/** The months a plan can move to: the next twelve, and its own when it is older. */
export function planMonths(today: LocalDate, startsOn: LocalDate): LocalDate[] {
  const months = upcomingMonthStarts(today);
  const start = monthStartOf(startsOn);
  const oldest = `${Number(today.slice(0, 4)) - 30}-01-01`;
  if (start >= oldest && !months.includes(start)) months.push(start);
  return months;
}
