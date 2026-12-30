import { createServerClient as createSsrClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "./database.types";
import { supabasePublicConfig } from "./env";
import { requestClient } from "./request-context";

function ssrClient(url: string, key: string, options: Parameters<typeof createSsrClient<Database>>[2]) {
  return createSsrClient<Database>(url, key, options);
}

export async function createServerClient(): Promise<ReturnType<typeof ssrClient>> {
  const native = requestClient(); // an action called by the native app (/api/m/action)
  if (native) return native as unknown as ReturnType<typeof ssrClient>;
  const config = supabasePublicConfig();
  if (!config) throw new Error("Supabase public configuration is missing");
  const cookieStore = await cookies();
  return ssrClient(
    config.url,
    config.key,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll(list) {
          try {
            list.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Server Component: middleware refreshes the session instead.
          }
        },
      },
    },
  );
}
