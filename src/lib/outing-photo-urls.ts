export type OutingPhotoUrlDeps = {
  /** The stored path of an outing's photo, read through the caller's session (null = none or not yours). */
  photoPath(outingId: string): Promise<string | null>
  /** Signs every path in one storage request. */
  signMany(paths: string[]): Promise<{ path: string | null; signedUrl: string | null }[]>
}

/**
 * Outing id -> short-lived photo URL. Paths are resolved per outing through the caller (the RPC is the
 * access check), then signed in ONE `createSignedUrls` batch instead of one storage round trip per photo.
 * Never throws: a failure means no photos, not a broken map.
 */
export async function signOutingPhotos(deps: OutingPhotoUrlDeps, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map()
  try {
    const resolved = await Promise.all(ids.map(async (id) => [id, await deps.photoPath(id)] as const))
    const byPath = new Map<string, string[]>()
    for (const [id, path] of resolved) {
      if (typeof path !== 'string' || path.length === 0) continue
      byPath.set(path, [...(byPath.get(path) ?? []), id])
    }
    if (byPath.size === 0) return new Map()
    const signed = await deps.signMany([...byPath.keys()])
    const out = new Map<string, string>()
    for (const row of signed) {
      if (!row.path || !row.signedUrl) continue
      for (const id of byPath.get(row.path) ?? []) out.set(id, row.signedUrl)
    }
    return out
  } catch {
    return new Map()
  }
}
