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
import { BACKGROUNDS, BACKGROUND_COOKIE, backgroundCookieOptions, isFreeBackground, type Background } from "@/lib/background";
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

/** Ajustes > Fondo. Four backgrounds are free; the rest, and the own photo, need an active Plus entitlement. */
export async function setBackground(bg: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (typeof bg !== "string" || !(BACKGROUNDS as readonly string[]).includes(bg)) {
    return { ok: false, error: "Ese fondo no está disponible." };
  }
  if (!isFreeBackground(bg as Background)) {
    const supabase = await createServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: "Inicia sesión para usar este fondo." };
    if (!(await loadPlusAccess(supabase)).hasPlus) return { ok: false, error: "Este fondo está disponible con Kizuna Plus." };
  }
  (await cookies()).set(BACKGROUND_COOKIE, bg as Background, backgroundCookieOptions(process.env.NODE_ENV === "production"));
  return { ok: true };
}
