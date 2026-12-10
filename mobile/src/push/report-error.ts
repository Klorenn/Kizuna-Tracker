type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<unknown>;

/**
 * Push failures to the web's /api/client-errors (anonymous, always 204): a token that cannot be fetched (no Firebase config in
 * the build) or a refused registration used to vanish in a catch, leaving users without push and nobody aware. The native user
 * agent tags the row as native. One report per stage per run. Never throws.
 */
export function createPushReporter(apiUrl: string, userAgent: string, fetchFn: FetchLike = fetch as never) {
  const sent = new Set<string>();
  return async (stage: "token" | "register", error: unknown): Promise<void> => {
    if (sent.has(stage)) return;
    sent.add(stage);
    const detail = error instanceof Error ? error.message : String(error);
    try {
      await fetchFn(`${apiUrl}/api/client-errors`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": userAgent },
        body: JSON.stringify({ kind: "error", message: `push ${stage}: ${detail}`, path: "/native/push" }),
      });
    } catch {
      // reporting is best effort
    }
  };
}
