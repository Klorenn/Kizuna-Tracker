import { datesInsideMonth, monthEndOf, validateOutingDraft, type PlacePick } from "@/domain/outings";
import type { LocalDate } from "@/domain/types";

/** The months an outing may fall in, the days that bound them, and the day the form starts on. */
export function formMonths(month: LocalDate, today: LocalDate, allowed?: LocalDate[]) {
  const months = allowed && allowed.length > 0 ? allowed : [month];
  const boundStart = months.reduce((earliest, start) => (start < earliest ? start : earliest));
  const boundEnd = monthEndOf(months.reduce((latest, start) => (start > latest ? start : latest)));
  return { months, boundStart, boundEnd, initialDay: today >= boundStart && today <= boundEnd ? today : boundStart };
}

/** A plan ready to send, with the month it falls in, or the line that says why not. `trip`: it is a stop of a trip. */
export function checkPlan(input: {
  place: PlacePick;
  startsOn: string;
  endsOn: string;
  note: string;
  months: LocalDate[];
  trip: boolean;
  friendId: string;
  guestName: string;
}): { ok: true; month: LocalDate } | { ok: false; error: string } {
  const { place, startsOn, endsOn, note, months, trip } = input;
  const month = months.find((start) => datesInsideMonth(startsOn, endsOn, start));
  if (!month) {
    return {
      ok: false,
      error: trip
        ? months.length > 1
          ? "Esa fecha no cae en un mes de este viaje."
          : "Esas fechas no caben en este mes."
        : "Esas fechas tienen que caer en los próximos 12 meses.",
    };
  }
  if (!trip && input.friendId && input.guestName.trim()) return { ok: false, error: "Elige un amigo o escribe un nombre, no los dos." };
  const check = validateOutingDraft({ place, startsOn, endsOn, note, month });
  return check.ok ? { ok: true, month } : { ok: false, error: check.error };
}
