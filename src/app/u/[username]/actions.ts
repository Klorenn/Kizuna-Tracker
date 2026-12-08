"use server";

import { revalidatePath } from "next/cache";
import { FRIEND_KINDS, storedFriendKind, type FriendKind } from "@/domain/friend-kind";
import { friendshipPairFilter } from "@/lib/friendship-filter";
import { createServerClient } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GENERIC = "No pudimos guardar la etiqueta. Inténtalo de nuevo.";

/** The label you give an accepted friend. Amigo clears it. Only you can see it. */
export async function setFriendKind(friendId: string, kind: FriendKind): Promise<Result> {
  if (!UUID.test(friendId) || !FRIEND_KINDS.includes(kind)) return { ok: false, error: GENERIC };
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Inicia sesión para continuar." };
  if (friendId === user.id) return { ok: false, error: GENERIC };

  const { data: friendship } = await supabase
    .from("friendships")
    .select("id")
    .eq("status", "accepted")
    .or(friendshipPairFilter(user.id, friendId))
    .maybeSingle();
  if (!friendship) return { ok: false, error: "Solo puedes etiquetar a un amigo." };

  const stored = storedFriendKind(kind);
  const write = stored
    ? await supabase.from("friend_labels").upsert(
        { user_id: user.id, friend_id: friendId, kind: stored },
        { onConflict: "user_id,friend_id" },
      )
    : await supabase.from("friend_labels").delete().eq("user_id", user.id).eq("friend_id", friendId);
  if (write.error) return { ok: false, error: GENERIC };

  revalidatePath("/u/[username]", "page");
  return { ok: true };
}
