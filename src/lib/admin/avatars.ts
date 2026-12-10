import { avatarSrcMap } from "@/lib/admin/view";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Profile photo URLs for the listed users (one query, ids are capped by every caller). A failed read
 * just returns an empty map, so the screens fall back to initials.
 */
export async function fetchAvatarSrcs(admin: ReturnType<typeof createAdminClient>, ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const { data, error } = await admin.from("profiles").select("id, avatar_path, avatar_updated_at").in("id", unique);
  return error ? new Map() : avatarSrcMap(data);
}
