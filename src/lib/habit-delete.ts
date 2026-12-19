import { GENERIC } from "@/lib/tracking-copy";

/**
 * Permanent habit deletion, shared by the owner's and the admin's server actions. Pure apart from
 * the storage client it is handed: no server-only imports.
 */
// a habit of a live group can be neither deleted nor archived (habits_group_guard); one of a reto can be archived
export const DELETE_HABIT_IN_USE =
  "Este hábito está en un reto o en un grupo y no se puede eliminar. Si está en un grupo activo, sal del grupo primero. Si es de un reto, archívalo.";
export const DELETE_HABIT_NOT_FOUND = "No encontramos ese hábito.";

/** Copy for a failed delete_habit call. */
export function deleteHabitMessage(raw: string | undefined): string {
  if (raw?.includes("habit_in_use")) return DELETE_HABIT_IN_USE;
  if (raw?.includes("habit_not_found")) return DELETE_HABIT_NOT_FOUND;
  return GENERIC;
}

/** Admin redirect code for a failed admin_delete_habit call. */
export function adminDeleteHabitCode(raw: string | undefined): "habit_in_use" | "not_found" | "failed" {
  if (raw?.includes("habit_in_use")) return "habit_in_use";
  if (raw?.includes("habit_not_found")) return "not_found";
  return "failed";
}

/** Admin redirect code for a failed admin_delete_checkin call. */
export function adminDeleteCheckinCode(raw: string | undefined): "not_found" | "failed" {
  if (raw?.includes("checkin_not_found")) return "not_found";
  return "failed";
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
// {user_id}/{checkin_id}.jpg and {user_id}/items/{checkin_item_id}.jpg, as the database checks them
const PROOF_PATH = new RegExp(`^${UUID}/(items/)?${UUID}\\.jpg$`, "i");

/** The proof photo paths an RPC returned; anything else is dropped, never sent to storage. */
export function proofPaths(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((p): p is string => typeof p === "string" && PROOF_PATH.test(p)) : [];
}

type Storage = { storage: { from(bucket: string): { remove(paths: string[]): Promise<{ error: unknown }> } } };
const CHUNK = 500;

/**
 * Removes deleted check-ins' photos from the proofs bucket. The rows are already gone, so a
 * failure is logged and reported (false) but never undoes or fails the delete.
 */
export async function removeProofs(client: Storage, paths: string[]): Promise<boolean> {
  try {
    for (let i = 0; i < paths.length; i += CHUNK) {
      const { error } = await client.storage.from("proofs").remove(paths.slice(i, i + CHUNK));
      if (error) throw error;
    }
    return true;
  } catch (e) {
    console.error("removeProofs failed", { count: paths.length, error: e instanceof Error ? e.message : e });
    return false;
  }
}
