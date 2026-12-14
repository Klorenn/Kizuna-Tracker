"use server";

import { cookies } from "next/headers";
import {
  COLORS,
  COLOR_COOKIE,
  FREE_COLORS,
  THEMES,
  THEME_COOKIE,
  colorCookieOptions,
  themeCookieOptions,
  type Color,
  type Theme,
} from "@/lib/theme";
import {
  BACKGROUNDS,
  BACKGROUND_COOKIE,
  BACKGROUND_STRENGTHS,
  BACKGROUND_STRENGTH_COOKIE,
  FREE_BACKGROUND_STRENGTHS,
  SURFACE_COOKIE,
  SURFACE_LEVELS,
  backgroundCookieOptions,
  isFreeBackground,
  type Background,
} from "@/lib/background";
import {
  CUSTOM_COLOR_COOKIE,
  SAVED_COLORS_COOKIE,
  parseHexColor,
  parseSavedColors,
  withSavedColor,
} from "@/lib/custom-color";
import { loadPlusAccess } from "@/lib/subscription-access";
import { createServerClient } from "@/lib/supabase/server";

/** Perfil > Tema. Works with or without a session: the theme is a device preference. */
export async function setTheme(theme: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (typeof theme !== "string" || !(THEMES as readonly string[]).includes(theme)) {
    return { ok: false, error: "Ese tema no está disponible." };
  }
  (await cookies()).set(THEME_COOKIE, theme as Theme, themeCookieOptions(process.env.NODE_ENV === "production"));
  return { ok: true };
}

/** Ajustes > Color. Four base palette choices are free; the full palette needs an active Plus entitlement. */
export async function setColor(color: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (typeof color !== "string" || !(COLORS as readonly string[]).includes(color)) {
    return { ok: false, error: "Ese color no está disponible." };
  }
  if (!(FREE_COLORS as readonly string[]).includes(color)) {
    const supabase = await createServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: "Inicia sesión para usar este color." };
    if (!(await loadPlusAccess(supabase)).hasPlus) return { ok: false, error: "Este color está disponible con Kizuna Plus." };
  }
  const jar = await cookies();
  jar.set(COLOR_COOKIE, color as Color, colorCookieOptions(process.env.NODE_ENV === "production"));
  // a named colour replaces an active custom one
  jar.delete(CUSTOM_COLOR_COOKIE);
  return { ok: true };
}

type Saved = { ok: true } | { ok: false; error: string };

/** Null when the caller has an active Plus entitlement, else the refusal to return. */
async function plusRefusal(signedOut: string, noPlus: string): Promise<{ ok: false; error: string } | null> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: signedOut };
  if (!(await loadPlusAccess(supabase)).hasPlus) return { ok: false, error: noPlus };
  return null;
}

/** Ajustes > Fondo. Four backgrounds are free; the rest, and the own photo, need an active Plus entitlement. */
export async function setBackground(bg: string): Promise<Saved> {
  if (typeof bg !== "string" || !(BACKGROUNDS as readonly string[]).includes(bg)) {
    return { ok: false, error: "Ese fondo no está disponible." };
  }
  if (!isFreeBackground(bg as Background)) {
    const refused = await plusRefusal("Inicia sesión para usar este fondo.", "Este fondo está disponible con Kizuna Plus.");
    if (refused) return refused;
  }
  (await cookies()).set(BACKGROUND_COOKIE, bg as Background, backgroundCookieOptions(process.env.NODE_ENV === "production"));
  return { ok: true };
}

/** Ajustes > Fondo > Intensidad. Suave and normal are free; intenso needs Plus. */
export async function setBackgroundStrength(strength: string): Promise<Saved> {
  if (typeof strength !== "string" || !(BACKGROUND_STRENGTHS as readonly string[]).includes(strength)) {
    return { ok: false, error: "Esa intensidad no está disponible." };
  }
  if (!(FREE_BACKGROUND_STRENGTHS as readonly string[]).includes(strength)) {
    const refused = await plusRefusal("Inicia sesión para usar esta intensidad.", "La intensidad máxima está disponible con Kizuna Plus.");
    if (refused) return refused;
  }
  (await cookies()).set(BACKGROUND_STRENGTH_COOKIE, strength, backgroundCookieOptions(process.env.NODE_ENV === "production"));
  return { ok: true };
}

/** Ajustes > Fondo > Botones y tarjetas: how see-through they are (0 to 80). Anything above 0 needs Plus. */
export async function setSurface(level: number): Promise<Saved> {
  if (typeof level !== "number" || !(SURFACE_LEVELS as readonly number[]).includes(level)) {
    return { ok: false, error: "Esa opción no está disponible." };
  }
  if (level > 0) {
    const refused = await plusRefusal("Inicia sesión para usar esta opción.", "Los botones translúcidos están disponibles con Kizuna Plus.");
    if (refused) return refused;
  }
  (await cookies()).set(SURFACE_COOKIE, String(level), backgroundCookieOptions(process.env.NODE_ENV === "production"));
  return { ok: true };
}

const CUSTOM_PLUS = "El color personalizado está disponible con Kizuna Plus.";
const CUSTOM_SIGNED_OUT = "Inicia sesión para usar un color personalizado.";
const BAD_HEX = "Ese color no es válido.";

/** Ajustes > Color > Personalizado (Plus): any `#rrggbb` as the accent. The named colour stays as the fallback. */
export async function setCustomColor(hex: string): Promise<Saved> {
  const color = parseHexColor(hex);
  if (!color) return { ok: false, error: BAD_HEX };
  const refused = await plusRefusal(CUSTOM_SIGNED_OUT, CUSTOM_PLUS);
  if (refused) return refused;
  (await cookies()).set(CUSTOM_COLOR_COOKIE, color, colorCookieOptions(process.env.NODE_ENV === "production"));
  return { ok: true };
}

type SavedColors = { ok: true; saved: string[] } | { ok: false; error: string };

/** Keeps a custom colour in this device's list (newest first, up to MAX_SAVED_COLORS). */
export async function saveCustomColor(hex: string): Promise<SavedColors> {
  const color = parseHexColor(hex);
  if (!color) return { ok: false, error: BAD_HEX };
  const refused = await plusRefusal(CUSTOM_SIGNED_OUT, CUSTOM_PLUS);
  if (refused) return refused;
  const jar = await cookies();
  const saved = withSavedColor(parseSavedColors(jar.get(SAVED_COLORS_COOKIE)?.value), color);
  jar.set(SAVED_COLORS_COOKIE, saved.join(","), colorCookieOptions(process.env.NODE_ENV === "production"));
  return { ok: true, saved };
}

/** Removes one saved colour. Needs no Plus: someone whose Plus ended can still tidy their list. */
export async function removeSavedColor(hex: string): Promise<SavedColors> {
  const color = parseHexColor(hex);
  if (!color) return { ok: false, error: BAD_HEX };
  const jar = await cookies();
  const saved = parseSavedColors(jar.get(SAVED_COLORS_COOKIE)?.value).filter((c) => c !== color);
  jar.set(SAVED_COLORS_COOKIE, saved.join(","), colorCookieOptions(process.env.NODE_ENV === "production"));
  return { ok: true, saved };
}
