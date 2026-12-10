type InviteResult = { ok: true; url: string } | { ok: false; error: string }

/**
 * A per-user memo of the invite link, shared by every invite button on the page. Keyed by the
 * signed-in user id, so switching accounts in the same tab never shares someone else's link.
 * Only a successful link is kept; a failure is retried on the next call.
 */
export function invitePrefetcher(load: () => Promise<InviteResult>, ttlMs: number) {
  const cache = new Map<string, { at: number; result: Promise<InviteResult> }>()
  return (userKey: string, now = Date.now()): Promise<InviteResult> => {
    const hit = cache.get(userKey)
    if (hit && now - hit.at <= ttlMs) return hit.result
    const result = load().catch((): InviteResult => ({ ok: false, error: '' }))
    cache.set(userKey, { at: now, result })
    void result.then((r) => {
      if (!r.ok && cache.get(userKey)?.result === result) cache.delete(userKey)
    })
    return result
  }
}
