import { contrast } from "@/lib/custom-color";
import { COLORS } from "@/lib/theme";
import { accents, darkTokens, lightTokens } from "./tokens.generated";
import { resolveTheme } from "./theme";

const of = (o: Partial<Parameters<typeof resolveTheme>[0]> = {}) => resolveTheme({ accent: "indigo", mode: "light", systemScheme: null, ...o });

describe("resolveTheme", () => {
  it("the chosen colour tints the page like the web's stylesheet, light (color-mix) and dark (oklch)", () => {
    const light = of();
    expect(light.isDark).toBe(false);
    // black 14% over #5a5ac2, then 16% of that over #fafafa
    expect(light.colors.accent).toBe("#4d4da7");
    expect(light.colors.ink).toBe(lightTokens.ink);
    const dark = of({ mode: "dark" });
    expect(dark.isDark).toBe(true);
    expect(dark.colors.accent).toBe(accents.indigo.dark.accent);
    expect(dark.colors.alert).toBe(darkTokens.alert);
    expect(dark.colors.bg).not.toBe(darkTokens.bg);
  });
  it("system follows the OS scheme (and falls back to light when unknown)", () => {
    expect(of({ mode: "system", systemScheme: "dark" }).isDark).toBe(true);
    expect(of({ mode: "system", systemScheme: "light" }).isDark).toBe(false);
    expect(of({ mode: "system" }).isDark).toBe(false);
    expect(of({ mode: "light", systemScheme: "dark" }).isDark).toBe(false);
  });
  it("text stays readable on the tinted page in every colour and mode, custom ones too", () => {
    for (const mode of ["light", "dark"] as const)
      for (const look of [...COLORS.map((accent) => ({ accent })), { customHex: "#22c55e" }, { customHex: "#ffee00" }]) {
        const { colors } = of({ mode, ...look });
        for (const on of [colors.bg, colors.surface]) {
          expect(contrast(colors.ink, on)).toBeGreaterThan(7);
          expect(contrast(colors.muted, on)).toBeGreaterThan(4.5);
        }
      }
  });
  it("a custom colour replaces the whole accent family and the cat follows it", () => {
    const t = of({ customHex: "#22c55e" });
    expect(t.colors.heat3).not.toBe(accents.indigo.light.heat3);
    for (const k of ["accent", "accentHover", "accent2", "accent2Hover", "accentSoft", "heat1", "heat4"] as const) expect(t.colors[k]).toMatch(/^#[0-9a-f]{6}$/);
    expect(t.colors.cat).toBe(t.colors.accent);
  });
  it("cards let the background through only when asked to, buttons half as much", () => {
    expect(of().glass.surface).toBe(of().colors.surface);
    const t = of({ surface: 40 });
    expect(t.glass.surface).toMatch(/,0\.6\)$/);
    expect(t.glass.accent).toMatch(/,0\.8\)$/);
  });
  it("exposes habit colors by key", () => {
    expect(of().habitColor("salvia")).toBe(lightTokens.habitSalvia);
    expect(of().habitColor("not-a-color")).toBe(lightTokens.habitIndigo);
  });
});
