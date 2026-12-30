/** "1 amigo en común" / "N amigos en común", else "Nuevo en Kizuna", else nothing. Never who the friends are. */
export function metaLine({ mutualCount = 0, isNew = false }: { mutualCount?: number; isNew?: boolean }): string | null {
  if (mutualCount > 0) return mutualCount === 1 ? "1 amigo en común" : `${mutualCount} amigos en común`;
  return isNew ? "Nuevo en Kizuna" : null;
}
