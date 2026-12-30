import type { QueryClient } from "@tanstack/react-query";
import { loadViewerProfile } from "@/lib/viewer";
import { currentSnapshot } from "../hoy/rollover";
import { supabase } from "../lib/supabase";
import { loadBookPicker, loadLastOutings, loadMediaPicker } from "../logs/data";
import { loadAjustes, loadPerfil } from "../profile/data";
import { loadWorkoutKit } from "../workout/data";
import type { Client } from "../data/use-saved";
import { withSettings } from "./settings";

type Load = (client: Client, userId: string) => Promise<unknown>;
/** The lists of the log forms change with every use: read again when older than this. */
const LISTS_MS = 60 * 60 * 1000;

const viewer: Load = async (client, userId) => {
  const me = await loadViewerProfile(client as never, userId);
  if (!me) throw new Error("no profile");
  return me;
};

let running = false;

/**
 * After a sync, the screens that can be written offline get a copy even if they were never opened: Ajustes, Cuerpo and
 * the lists of the log types this account uses. One at a time and only what is missing or old; opening a screen reads it anyway.
 */
export async function keepOfflineCopies(queries: QueryClient, userId: string): Promise<void> {
  if (running) return;
  running = true;
  try {
    const types = new Set((currentSnapshot(userId)?.habits ?? []).map((h) => h.log_type));
    const wanted: [key: string[], load: Load, maxAge: number][] = [
      [["viewer"], viewer, Infinity],
      [["ajustes"], loadAjustes, Infinity],
      [["perfil"], loadPerfil, Infinity],
      ...(types.has("reading") ? [[["log-kit", "lectura"], loadBookPicker, LISTS_MS] as [string[], Load, number]] : []),
      ...(types.has("watch") ? [[["log-kit", "visto"], loadMediaPicker, LISTS_MS] as [string[], Load, number]] : []),
      ...(types.has("cardio") ? [[["log-kit", "cardio"], loadLastOutings, LISTS_MS] as [string[], Load, number]] : []),
      ...(types.has("workout") ? [[["log-kit", "workout"], loadWorkoutKit, LISTS_MS] as [string[], Load, number]] : []),
    ];
    for (const [key, load, maxAge] of wanted) {
      const queryKey = [userId, ...key];
      const state = queries.getQueryState(queryKey);
      if (state?.data !== undefined && Date.now() - state.dataUpdatedAt < maxAge) continue;
      await queries.prefetchQuery({ queryKey, queryFn: async () => withSettings(userId, key, await load(supabase(), userId)), staleTime: 0, retry: false });
    }
  } finally {
    running = false;
  }
}
