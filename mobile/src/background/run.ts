import { syncHoy, type SyncResult } from "../hoy/engine";
import { supabase } from "../lib/supabase";
import { flushSettings } from "../offline/settings";

export type BackgroundDeps = { userId?: () => Promise<string | null>; sync?: (userId: string) => Promise<SyncResult>; settings?: (userId: string) => Promise<boolean>; blocks?: (userId: string) => Promise<void> };

async function signedInUser(): Promise<string | null> {
  const { data } = await supabase().auth.getSession();
  return data.session?.user.id ?? null;
}

/** Loaded only here: the timers bring notifications and the saved screens with them. */
const sendBlocks = async (userId: string) => (await import("../pomodoro/wiring")).sendStoredBlocks(userId);

/**
 * One background run: the signed-in account's queue, then its Hoy, its settings and the finished Pomodoro blocks. With no session there is nothing to do and nothing is
 * sent. Never throws, and never signs anyone out: a failed refresh of the session just waits for the next run.
 */
export async function runBackgroundSync(deps: BackgroundDeps = {}): Promise<boolean> {
  try {
    const userId = await (deps.userId ?? signedInUser)();
    if (!userId) return true;
    const hoy = await (deps.sync ?? syncHoy)(userId);
    const settings = await (deps.settings ?? flushSettings)(userId);
    // a block only counts on its own day: it does not wait for the app to be opened
    await (deps.blocks ?? sendBlocks)(userId);
    return hoy === "done" && settings;
  } catch {
    return false;
  }
}
