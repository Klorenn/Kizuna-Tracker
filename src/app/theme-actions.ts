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
  FREE_SURFACES,
  SURFACES,
  SURFACE_COOKIE,
  backgroundCookieOptions,
  isFreeBackground,
  type Background,
} from "@/lib/background";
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
  (await cookies()).set(COLOR_COOKIE, color as Color, colorCookieOptions(process.env.NODE_ENV === "production"));
  return { ok: true };
}

type Saved = { ok: true } | { ok: false; error: string };

/** Null when the caller has an active Plus entitlement, else the refusal to return. */
async function plusRefusal(signedOut: string, noPlus: string): Promise<Saved | null> {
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

/** Ajustes > Fondo > Botones y tarjetas. Translucent surfaces need Plus. */
export async function setSurface(surface: string): Promise<Saved> {
  if (typeof surface !== "string" || !(SURFACES as readonly string[]).includes(surface)) {
    return { ok: false, error: "Esa opción no está disponible." };
  }
  if (!(FREE_SURFACES as readonly string[]).includes(surface)) {
    const refused = await plusRefusal("Inicia sesión para usar esta opción.", "Los botones translúcidos están disponibles con Kizuna Plus.");
    if (refused) return refused;
  }
  (await cookies()).set(SURFACE_COOKIE, surface, backgroundCookieOptions(process.env.NODE_ENV === "production"));
  return { ok: true };
}
