import type { SupabaseClient } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import type { Database } from "@/lib/supabase/database.types";
import { useSession } from "../auth/session";
import { supabase } from "../lib/supabase";
import { withSettings } from "../offline/settings";

export type Client = SupabaseClient<Database>;
export type Saved<T> = {
  /** the last copy, at once; undefined only when this phone never had one */
  data: T | undefined;
  /** when that copy was read (ms), or null */
  savedAt: number | null;
  refreshing: boolean;
  /** the last read failed; `data` is still the copy */
  failed: boolean;
  refresh: () => Promise<void>;
};

const REFRESH_MS = 10_000;

/**
 * What a screen shows: its last copy from this phone, and a read behind it that replaces the copy when it answers. The key
 * carries the account, so one account never sees another's copy. `load` throws on a failed read; `T` must be plain JSON
 * (no Map, Set or Date), because the copy is stored as text.
 */
export function useSaved<T>(key: readonly unknown[], load: (client: Client, userId: string) => Promise<T>): Saved<T> {
  const userId = useSession().session?.user.id ?? "";
  const q = useQuery({ queryKey: [userId, ...key], queryFn: async () => withSettings(userId, key, await load(supabase(), userId)), enabled: userId !== "" });
  return {
    data: q.data as T | undefined,
    savedAt: q.dataUpdatedAt || null,
    refreshing: q.isFetching,
    failed: q.isError || q.fetchStatus === "paused",
    // with no network the read stays paused, and the spinner must not wait for it
    refresh: async () => void (await Promise.race([q.refetch(), new Promise((done) => setTimeout(done, REFRESH_MS))])),
  };
}
