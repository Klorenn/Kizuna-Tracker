import { avatarMap, type AdminAvatar } from "@/lib/admin/view";
import { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Photos/presets plus the ids hidden from friend search (profiles.hidden_by_admin = true) for the listed users: one
 * profiles query (ids are capped by every caller). A failed read returns empty results, so the screens fall back to
 * initials and show no "Oculta" badge.
 */
export async function fetchListedProfiles(
  admin: AdminClient,
  ids: string[],
): Promise<{ avatars: Map<string, AdminAvatar>; hidden: Set<string> }> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return { avatars: new Map(), hidden: new Set() };
  const { data, error } = await admin
    .from("profiles")
    .select("id, avatar_path, avatar_updated_at, avatar_preset, hidden_by_admin")
    .in("id", unique);
  if (error) return { avatars: new Map(), hidden: new Set() };
  return { avatars: avatarMap(data), hidden: new Set((data ?? []).filter((r) => r.hidden_by_admin === true).map((r) => r.id)) };
}

/** Profile photos and picked presets for the listed users. */
export async function fetchAvatarSrcs(admin: AdminClient, ids: string[]): Promise<Map<string, AdminAvatar>> {
  return (await fetchListedProfiles(admin, ids)).avatars;
}
