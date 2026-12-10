import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(process.cwd(), "src/app/(admin)/admin");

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
    // 7 pages + 3 action files today; a wrong ROOT must not pass with an empty list
    expect(files.length).toBeGreaterThanOrEqual(10);
    expect(files.some((f) => f.endsWith("/usuarios/actions.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/ajustes/page.tsx"))).toBe(true);
    expect(files.some((f) => f.endsWith("/ajustes/actions.ts"))).toBe(true);
  });
  it("admin no longer lives inside the app shell group", () => {
    expect(existsSync(join(process.cwd(), "src/app/(app)/admin"))).toBe(false);
  });
  it("the admin layout gates too", () => {
    expect(strip(readFileSync(join(ROOT, "layout.tsx"), "utf8"))).toContain("await requireAdmin()");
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
