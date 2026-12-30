import { DEFAULT_BACKGROUND_LEVEL, type Background, type BackgroundLevel, type SurfaceLevel } from "@/lib/background";
import { paletteFrom, type PaletteVar } from "@/lib/custom-color";
import { alpha, mix, oklchFrom } from "../look/color";
import { accents, darkTokens, lightTokens, radius, space, type AccentName } from "./tokens.generated";

export type ThemeMode = "system" | "light" | "dark";
export type SystemScheme = "light" | "dark" | null | undefined;
export type ThemeColors = Record<keyof typeof lightTokens, string> & { cat: string; cat2: string };

export type Theme = {
  isDark: boolean;
  colors: ThemeColors;
  radius: typeof radius;
  space: typeof space;
  /** A habit's identity color by its stored key (indigo for anything unknown). */
  habitColor(key: string | null | undefined): string;
  /** the background behind the screens and how much of it shows (src/look) */
  background: Background;
  strength: BackgroundLevel;
  /** what cards, filled buttons and the bottom bar are painted with: see-through when the person asked for it */
  glass: { surface: string; accent: string; bar: string };
};

const HABIT_KEYS = ["salvia", "durazno", "lavanda", "arena", "cielo", "rosa", "oliva", "indigo"] as const;

const FAMILY = ["accent", "accentHover", "accent2", "accent2Hover", "accentSoft", "heat1", "heat2", "heat3", "heat4"] as const;
type Family = Record<(typeof FAMILY)[number], string>;

/** The accent family of a custom colour, by the web's palette rules. */
function customFamily(hex: string, isDark: boolean): Family {
  const pal = paletteFrom(hex);
  const css = (k: string) => `--pal-${isDark ? "dark-" : ""}${k.replace(/Hover$/, "-hover").replace(/Soft$/, "-soft").replace(/^heat/, "heat-")}` as PaletteVar;
  return Object.fromEntries(FAMILY.map((k) => [k, pal[css(k)]])) as Family;
}

/** The chosen colour tints the page, cards, fields and lines (last blocks of src/styles/tokens.css). */
function tinted(family: Family, isDark: boolean): Partial<ThemeColors> {
  if (!isDark) {
    const accent = mix("#000000", 14, family.accent);
    const paper = mix(accent, 16, lightTokens.paper);
    return { accent, accentHover: mix("#000000", 14, family.accentHover), paper, bg: paper, surface: mix(accent, 6, lightTokens.surface), field: mix(accent, 18, lightTokens.field), line: mix(accent, 28, lightTokens.line), muted: mix(accent, 10, "#505050") };
  }
  const at = (l: number, chroma: number) => oklchFrom(family.accent, (c) => ({ l, c: c.c * chroma, h: c.h }));
  const paper = at(0.17, 0.32);
  return { paper, bg: paper, surface: at(0.225, 0.4), field: at(0.27, 0.45), raised: at(0.33, 0.5), line: at(0.36, 0.55), muted: mix(family.accent, 12, darkTokens.muted) };
}

export type LookInput = { accent: AccentName; mode: ThemeMode; systemScheme: SystemScheme; customHex?: string | null; background?: Background; strength?: BackgroundLevel; surface?: SurfaceLevel };

/** The look of this phone to tokens, by the same rules as the web's stylesheet; the cat follows the accent. */
export function resolveTheme({ accent, mode, systemScheme, customHex, background = "liso", strength = DEFAULT_BACKGROUND_LEVEL, surface = 0 }: LookInput): Theme {
  const isDark = mode === "dark" || (mode === "system" && systemScheme === "dark");
  const family = customHex ? customFamily(customHex, isDark) : (accents[accent] ?? accents.indigo)[isDark ? "dark" : "light"];
  const colors = { ...(isDark ? darkTokens : lightTokens), ...family, ...tinted(family, isDark) } as ThemeColors;
  colors.cat = colors.accent;
  colors.cat2 = colors.accent2;
  return {
    isDark,
    colors,
    radius,
    space,
    background,
    strength,
    glass: { surface: alpha(colors.surface, 100 - surface), accent: alpha(colors.accent, 100 - surface / 2), bar: alpha(colors.paper, Math.round(100 - surface * 0.7)) },
    habitColor(key) {
      const k = (HABIT_KEYS as readonly string[]).includes(key ?? "") ? (key as (typeof HABIT_KEYS)[number]) : "indigo";
      return colors[`habit${k[0].toUpperCase()}${k.slice(1)}` as keyof ThemeColors];
    },
  };
}
