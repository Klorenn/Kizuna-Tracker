export type CheckinExportRow = { date: string; habit: string; recordedAt: string };

function csvCell(value: string) {
  const safe = /^[\s]*[=+@-]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** Spreadsheet-safe CSV for the signed-in user's check-ins. */
export function checkinExportCsv(rows: CheckinExportRow[]): string {
  const data = [["fecha", "hábito", "registrado_en"], ...rows.map((row) => [row.date, row.habit, row.recordedAt])];
  return `\uFEFF${data.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}
