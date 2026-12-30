// Regenerates src/icons/phosphor.generated.ts with every Phosphor icon the web uses (plus the app's own extras).
// Usage, from mobile/:  node scripts/gen-phosphor.mjs
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const root = join(import.meta.dirname, "../..");
const DEFS = join(root, "node_modules/@phosphor-icons/react/dist/defs");
const EXTRA = ["Books", "CalendarPlus", "Crown", "Hash", "Path", "Star", "Heart", "Lightbulb", "Funnel", "SortAscending", "NavigationArrow", "Crosshair", "PaperPlaneTilt", "Smiley", "Medal", "Scales", "Ruler", "XCircle", "DotsSixVertical", "CaretUp"];
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(n) ? [p] : []; });
const names = new Set(EXTRA);
for (const f of walk(join(root, "src"))) {
  for (const m of readFileSync(f, "utf8").matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*"@phosphor-icons\/react[^"]*"/g)) {
    for (const part of m[1].split(",")) { const n = part.trim().replace(/^type\s+/, "").split(" as ")[0].trim(); if (n && n !== "Icon" && n !== "IconProps") names.add(n); }
  }
}
const kebab = (n) => n.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/([A-Z])([A-Z][a-z])/g, "$1-$2").toLowerCase();
const WEIGHTS = ["light", "regular", "bold", "fill"];
const lines = [];
for (const n of [...names].sort()) {
  let src; try { src = readFileSync(join(DEFS, `${n}.es.js`), "utf8"); } catch { console.warn("no icon", n); continue; }
  const entry = {};
  for (const w of WEIGHTS) {
    const at = src.indexOf(`"${w}"`); const next = Math.min(...["bold", "duotone", "fill", "light", "regular", "thin"].map((x) => src.indexOf(`"${x}"`, at + 3)).filter((i) => i > 0), src.length);
    entry[w] = [...src.slice(at, next).matchAll(/d: "([^"]+)"/g)].map((m) => m[1]).join("");
    if (!entry[w]) throw new Error(`${n} ${w}`);
  }
  lines.push(`  "${kebab(n)}": ${JSON.stringify(entry)},`);
}
writeFileSync(join(import.meta.dirname, "../src/icons/phosphor.generated.ts"), `// GENERATED from @phosphor-icons/react (MIT) path data, 256x256 viewBox, by scripts/gen-phosphor.mjs. Do not edit by hand.

export type PhosphorWeight = ${WEIGHTS.map((w) => `"${w}"`).join(" | ")};

export const PHOSPHOR_PATHS = {
${lines.join("\n")}
} as const satisfies Record<string, Record<PhosphorWeight, string>>;

export type PhosphorName = keyof typeof PHOSPHOR_PATHS;
`);
console.log(lines.length, "icons");
