import type { SupabaseClient } from "@supabase/supabase-js";
import { read } from "@/lib/read";
import type { Database } from "@/lib/supabase/database.types";

export type Db = SupabaseClient<Database>;

/**
 * How the challenge loaders treat a failed read. The web page shows what it could read (`strict` off); the app throws,
 * so its saved copy is never replaced by a half-empty one.
 */
export const reader = (strict: boolean) => ({
  ok<R extends { data: unknown; error?: { message: string } | null }>(res: R): R {
    if (strict) read(res);
    return res;
  },
  or:
    <T>(fallback: T) =>
    (error: unknown): T => {
      if (strict) throw error;
      return fallback;
    },
});
