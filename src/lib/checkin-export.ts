export type CheckinExportRow = { date: string; habit: string; recordedAt: string };

function csvCell(value: string) {
  // formula injection: a leading = + @ - (after spaces), or a leading tab or carriage return
  const safe = /^(?:\s*[=+@-]|[\t\r])/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** Spreadsheet-safe CSV for the signed-in user's check-ins. */
export function checkinExportCsv(rows: CheckinExportRow[]): string {
  const data = [["fecha", "hábito", "registrado_en"], ...rows.map((row) => [row.date, row.habit, row.recordedAt])];
  return `\uFEFF${data.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}

/** Response headers of the CSV download (web and app routes). */
export const CSV_HEADERS = {
  "Content-Type": "text/csv; charset=utf-8",
  "Content-Disposition": 'attachment; filename="kizuna-registros.csv"',
  "Cache-Control": "private, no-store",
} as const;
