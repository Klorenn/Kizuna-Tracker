import { useEffect, useState } from "react";
import { PROOF_SIGNED_SECONDS, mergeSignedUrls } from "@/lib/signed-url-state";
import { supabase } from "../lib/supabase";

/** Signed links last 300 s; reuse them for at most 240 s. */
const REUSE_MS = 240_000;
const cache = new Map<string, { url: string; at: number }>();

/** Links to proof photos, signed with the person's own session. Undefined while it loads, null when it cannot be signed. */
export function useSignedUrls(paths: string[]): Record<string, string | null | undefined> {
  const key = [...new Set(paths)].sort().join("|");
  const [urls, setUrls] = useState<Record<string, string | null>>({});
  useEffect(() => {
    const list = key ? key.split("|") : [];
    const known: Record<string, string> = {};
    for (const p of list) {
      const hit = cache.get(p);
      if (hit && Date.now() - hit.at < REUSE_MS) known[p] = hit.url;
    }
    const missing = list.filter((p) => !known[p]);
    setUrls((prev) => mergeSignedUrls(prev, list, known));
    if (missing.length === 0) return;
    let live = true;
    const done = (rows: { path: string | null; signedUrl: string | null; error: string | null }[]) => {
      const got = Object.fromEntries(
        missing.map((p) => {
          const row = rows.find((r) => r.path === p);
          const url = row && !row.error && row.signedUrl ? row.signedUrl : null;
          if (url) cache.set(p, { url, at: Date.now() }); // a failure is not kept: the next open tries again
          return [p, url];
        }),
      );
      if (live) setUrls((prev) => ({ ...prev, ...got }));
    };
    supabase().storage.from("proofs").createSignedUrls(missing, PROOF_SIGNED_SECONDS).then(({ data }) => done(data ?? []), () => done([]));
    return () => {
      live = false;
    };
  }, [key]);
  return urls;
}
