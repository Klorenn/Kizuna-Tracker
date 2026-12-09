import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(process.cwd(), "src/app/(app)/admin");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const files = walk(ROOT).filter((f) => /(^|\/)(page\.tsx|actions\.ts)$/.test(f));

describe("admin gate coverage", () => {
  it("finds admin pages and actions", () => {
    expect(files.length).toBeGreaterThan(0);
  });
  it.each(files)("%s calls await requireAdmin()", (file) => {
    expect(readFileSync(file, "utf8")).toContain("await requireAdmin()");
  });
});
