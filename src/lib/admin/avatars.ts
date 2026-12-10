import { avatarMap, type AdminAvatar } from "@/lib/admin/view";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Profile photos and picked presets for the listed users (one query, ids are capped by every caller). A failed read
 * just returns an empty map, so the screens fall back to initials.
 */
export async function fetchAvatarSrcs(admin: ReturnType<typeof createAdminClient>, ids: string[]): Promise<Map<string, AdminAvatar>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const { data, error } = await admin.from("profiles").select("id, avatar_path, avatar_updated_at, avatar_preset").in("id", unique);
  return error ? new Map() : avatarMap(data);
}
