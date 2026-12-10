import { describe, expect, it } from "vitest";
import { checkinExportCsv } from "@/lib/checkin-export";

describe("Plus check-in export", () => {
  it("exports only the requested fields with a UTF-8 BOM", () => {
    expect(checkinExportCsv([{ date: "2026-12-08", habit: "Gimnasio", recordedAt: "2026-12-08T10:00:00Z" }])).toBe(
      '\uFEFF"fecha","hábito","registrado_en"\r\n"2026-12-08","Gimnasio","2026-12-08T10:00:00Z"',
    );
  });

  it("escapes quotes and prevents spreadsheet formula execution", () => {
    const csv = checkinExportCsv([{ date: "2026-12-08", habit: '=HYPERLINK("https://bad.test")', recordedAt: "@SUM(1,2)" }]);
    expect(csv).toContain(`"'=HYPERLINK(""https://bad.test"")"`);
    expect(csv).toContain("'@SUM(1,2)");
  });

  it("neutralizes a leading tab or carriage return too", () => {
    const csv = checkinExportCsv([{ date: "2026-12-08", habit: "\tcmd", recordedAt: "\rx" }]);
    expect(csv).toContain(`"'\tcmd"`);
    expect(csv).toContain(`"'\rx"`);
    expect(checkinExportCsv([{ date: "2026-12-08", habit: "Leer", recordedAt: "x" }])).toContain('"Leer"');
  });
});
