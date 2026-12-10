/** Installed app version vs the owner's minimum (admin Ajustes -> get_app_settings().min_android_version). */

export const SEMVER_RE = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

export function parseSemver(v: string | null | undefined): [number, number, number] | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!SEMVER_RE.test(t)) return null;
  const [a, b, c] = t.split(".").map(Number);
  return [a, b, c];
}

/** -1 / 0 / 1, or null when either side is not x.y.z. */
export function compareSemver(a: string | null | undefined, b: string | null | undefined): -1 | 0 | 1 | null {
  const x = parseSemver(a);
  const y = parseSemver(b);
  if (!x || !y) return null;
  for (let i = 0; i < 3; i++) {
    if (x[i] < y[i]) return -1;
    if (x[i] > y[i]) return 1;
  }
  return 0;
}

/** True only when both versions are readable and installed < min: anything unknown fails open. */
export function needsUpdate(installed: string | null | undefined, min: string | null | undefined): boolean {
  return compareSemver(installed, min) === -1;
}

type RpcClient = { rpc: (fn: "get_app_settings") => PromiseLike<{ data: unknown; error: unknown }> };

/** The minimum Android version, or null when unset or unreadable (offline, error, garbage): never blocks on doubt. */
export async function fetchMinAndroidVersion(client: RpcClient): Promise<string | null> {
  try {
    const { data, error } = await client.rpc("get_app_settings");
    if (error) return null;
    const row = Array.isArray(data) ? data[0] : data;
    const min = row && typeof row === "object" ? (row as { min_android_version?: unknown }).min_android_version : null;
    return typeof min === "string" && parseSemver(min) ? min.trim() : null;
  } catch {
    return null;
  }
}
