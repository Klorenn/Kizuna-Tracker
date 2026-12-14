"use server";

import { cookies } from "next/headers";
import { ADMIN_BAR_COOKIE } from "@/lib/admin/admin-bar";
import { isAdminUser } from "@/lib/client-errors/admin";
import { createServerClient } from "@/lib/supabase/server";
import { themeCookieOptions } from "@/lib/theme";

/** Hides or shows the admin strip on this device. Only an admin can call it; anyone else gets the same refusal. */
export async function setAdminBarVisible(visible: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createServerClient();
  const { data } = await supabase.auth.getUser();
  if (typeof visible !== "boolean" || !isAdminUser(data?.user?.id, process.env.ADMIN_USER_IDS)) {
    return { ok: false, error: "No pudimos guardar el cambio." };
  }
  (await cookies()).set(ADMIN_BAR_COOKIE, visible ? "shown" : "hidden", themeCookieOptions(process.env.NODE_ENV === "production"));
  return { ok: true };
}
