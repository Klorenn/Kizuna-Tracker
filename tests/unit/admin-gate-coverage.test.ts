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

const all = walk(ROOT).filter((f) => /\.tsx?$/.test(f));
const files = all.filter((f) => /(^|\/)(page\.tsx|actions\.ts|route\.ts)$/.test(f));
const usingClient = all.filter((f) => readFileSync(f, "utf8").includes("createAdminClient("));

const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

describe("admin gate coverage", () => {
  it("finds admin pages and actions", () => {
    expect(files.length).toBeGreaterThan(0);
  });
  it.each(files)("%s calls await requireAdmin()", (file) => {
    expect(strip(readFileSync(file, "utf8"))).toContain("await requireAdmin()");
  });
  it.each(usingClient)("%s gates before creating the admin client", (file) => {
    const src = strip(readFileSync(file, "utf8"));
    const client = src.indexOf("createAdminClient(");
    if (client === -1) return;
    const gate = src.indexOf("await requireAdmin()");
    expect(gate).toBeGreaterThanOrEqual(0);
    expect(gate).toBeLessThan(client);
  });
});
