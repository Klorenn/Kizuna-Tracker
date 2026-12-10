import "server-only";
import { createClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import type { Database } from "@/lib/supabase/database.types";
import { supabasePublicConfig } from "@/lib/supabase/env";
import { APP_SETTINGS_TAG, FAIL_OPEN_SETTINGS, publicSettingsFrom, type PublicSettings } from "@/lib/app-settings";

/**
 * get_app_settings() over the public key (no cookies, so it can be cached across requests). A failed read
 * throws inside the cache, so it is never stored; the admin save revalidates the tag.
 */
const cachedRead = unstable_cache(
  async () => {
    const cfg = supabasePublicConfig();
    if (!cfg) throw new Error("Supabase public configuration is missing");
    const client = createClient<Database>(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await client.rpc("get_app_settings");
    if (error) throw new Error(error.message);
    return data ?? null;
  },
  ["app-settings:v1"],
  { tags: [APP_SETTINGS_TAG], revalidate: 60 },
);

/** Public settings for the app; FAIL_OPEN on any error (logged). */
export async function readPublicSettings(): Promise<PublicSettings> {
  try {
    return publicSettingsFrom(await cachedRead());
  } catch (e) {
    console.error("[app-settings] read failed, failing open:", e instanceof Error ? e.message : e);
    return { ...FAIL_OPEN_SETTINGS };
  }
}

export async function readSignupsOpen(): Promise<boolean> {
  return (await readPublicSettings()).signupsOpen;
}
