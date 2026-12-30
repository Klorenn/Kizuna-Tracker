import { syncHoy, type SyncResult } from "../hoy/engine";
import { supabase } from "../lib/supabase";

export type BackgroundDeps = { userId?: () => Promise<string | null>; sync?: (userId: string) => Promise<SyncResult> };

async function signedInUser(): Promise<string | null> {
  const { data } = await supabase().auth.getSession();
  return data.session?.user.id ?? null;
}

/**
 * One background run: the signed-in account's queue, then its Hoy. With no session there is nothing to do and nothing is
 * sent. Never throws, and never signs anyone out: a failed refresh of the session just waits for the next run.
 */
export async function runBackgroundSync(deps: BackgroundDeps = {}): Promise<boolean> {
  try {
    const userId = await (deps.userId ?? signedInUser)();
    if (!userId) return true;
    return (await (deps.sync ?? syncHoy)(userId)) === "done";
  } catch {
    return false;
  }
}
