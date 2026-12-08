import { periodsFor } from "./challenges";
import { formatCLP } from "./ledger";
import type { Frequency, LocalDate } from "./types";

export const PRACTICE_MAX_WEEKS = 4;

export type PracticeTerms = {
  startsOn: LocalDate;
  weeks: number;
  frequency: Frequency;
  fineAmount: number;
};

export type PracticeReport = {
  owed: number;
  /** Closed periods that missed the target. A written stake or "sin multa" owes $0 and still counts here. */
  missed: number;
  finished: boolean;
  current: { index: number; total: number; done: number; needed: number; end: LocalDate } | null;
};

/** Closed periods that were missed add the fine. The open period never does. */
export function practiceReport(p: PracticeTerms, dates: readonly LocalDate[], today: LocalDate): PracticeReport {
  const periods = periodsFor(p.startsOn, p.weeks, p.frequency);
  const total = periods.length;
  let owed = 0;
  let missed = 0;
  let current: PracticeReport["current"] = null;
  for (let i = 0; i < periods.length; i++) {
    const period = periods[i];
    const needed = p.frequency.type === "daily" ? 1 : p.frequency.target;
    const done = new Set(dates.filter((d) => d >= period.start && d <= period.end)).size;
    if (today > period.end) {
      if (done < needed) {
        owed += p.fineAmount;
        missed += 1;
      }
    } else if (today >= period.start && today <= period.end) {
      current = { index: i + 1, total, done, needed, end: period.end };
    }
  }
  const last = periods[periods.length - 1];
  return { owed, missed, finished: last ? today > last.end : true, current };
}

function practiceNote(note: string | null | undefined): string | null {
  const trimmed = note?.trim() ?? "";
  return trimmed.length === 0 ? null : trimmed;
}

/** What the open or finished practice card says. Money names the amount. A note names the consequence. */
export function practiceStatusLine(report: PracticeReport, fineAmount: number, stakeNote: string | null | undefined): string {
  const note = practiceNote(stakeNote);
  if (!report.finished) {
    const week = report.current
      ? `Semana ${report.current.index} de ${report.current.total}: ${report.current.done} de ${report.current.needed}. `
      : "";
    if (fineAmount > 0) return `${week}Si no llegas, anotas ${formatCLP(fineAmount)}.`;
    if (note) return `${week}Si no llegas, anotas: ${note}.`;
    return `${week}Si no llegas, queda anotado.`;
  }
  if (report.missed === 0) return "Terminó. Cumpliste la práctica.";
  if (fineAmount > 0) return `Terminó. Anotas ${formatCLP(report.owed)} de práctica.`;
  if (note) return `Terminó. La consecuencia es: ${note}.`;
  return "Terminó. No llegaste.";
}

export function validatePracticeInput(input: {
  habitId: string;
  target: number;
  weeks: number;
  fineAmount: number;
  /** Trimmed before it is stored. Empty means there is no written consequence. */
  stakeNote?: string | null;
  /** Omitted inputs are inferred the same way as a challenge: a fine, a note, or neither. */
  stake?: "money" | "none" | "custom";
}): { ok: true } | { ok: false; error: string } {
  if (!input.habitId) return { ok: false, error: "Elige un hábito." };
  if (!Number.isInteger(input.target) || input.target < 1 || input.target > 7) {
    return { ok: false, error: "Elige entre 1 y 7 días por semana." };
  }
  if (!Number.isInteger(input.weeks) || input.weeks < 1 || input.weeks > PRACTICE_MAX_WEEKS) {
    return { ok: false, error: "La práctica dura de 1 a 4 semanas." };
  }
  const note = practiceNote(input.stakeNote);
  const stake = input.stake ?? (input.fineAmount > 0 ? "money" : note ? "custom" : "none");
  if (stake === "money") {
    if (!Number.isInteger(input.fineAmount) || input.fineAmount < 1 || input.fineAmount > 10_000_000) {
      return { ok: false, error: "La multa debe ser un monto entero entre $1 y $10.000.000." };
    }
    if (note) return { ok: false, error: "Elige multa o una consecuencia, no las dos." };
  } else if (stake === "none") {
    if (input.fineAmount !== 0 || note) return { ok: false, error: "Sin multa no lleva monto ni consecuencia." };
  } else {
    if (input.fineAmount !== 0) return { ok: false, error: "Elige multa o una consecuencia, no las dos." };
    if (!note) return { ok: false, error: "Escribe la consecuencia." };
    if (note.length > 80) return { ok: false, error: "La consecuencia puede tener hasta 80 caracteres." };
  }
  return { ok: true };
}
