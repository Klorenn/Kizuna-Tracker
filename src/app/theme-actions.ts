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
import { hasPlusAccess } from "@/lib/subscription-access";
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
    const { data: entitlement } = await supabase.from("subscription_entitlements").select("status,expires_at").maybeSingle();
    if (!hasPlusAccess(entitlement)) return { ok: false, error: "Este color está disponible con Kizuna Plus." };
  }
  (await cookies()).set(COLOR_COOKIE, color as Color, colorCookieOptions(process.env.NODE_ENV === "production"));
  return { ok: true };
}
