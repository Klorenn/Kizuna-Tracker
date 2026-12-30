/**
 * How the native app sends a server action's arguments: JSON, or multipart when an argument carries a file. In the JSON a
 * file is `{"$file": "f0"}` (the name of its part) and a FormData argument is `{"$form": {...}}`.
 */
export type ActionResponse =
  | { ok: true; value: unknown }
  | { ok: true; redirect: string }
  | { ok: false; error: string };

type FileSource = (name: string) => File | null;

function revive(v: unknown, file: FileSource, depth = 0): unknown {
  if (depth > 12) throw new Error("too_deep");
  if (Array.isArray(v)) return v.map((x) => revive(x, file, depth + 1));
  if (!v || typeof v !== "object") return v;
  const o = v as Record<string, unknown>;
  if (typeof o.$file === "string") {
    const f = file(o.$file);
    if (!f) throw new Error("missing_file");
    return f;
  }
  if (o.$form && typeof o.$form === "object") {
    const form = new FormData();
    for (const [k, x] of Object.entries(o.$form as Record<string, unknown>)) {
      const value = revive(x, file, depth + 1);
      form.append(k, value instanceof File ? value : String(value));
    }
    return form;
  }
  return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, revive(x, file, depth + 1)]));
}

/** The `args` list with files and forms put back, or null when it is not a valid list. */
export function reviveArgs(raw: unknown, file: FileSource = () => null): unknown[] | null {
  if (!Array.isArray(raw) || raw.length > 8) return null;
  try {
    return raw.map((a) => revive(a, file));
  } catch {
    return null;
  }
}

/** The path of the error Next's `redirect()` throws, or null for any other error. */
export function redirectPath(e: unknown): string | null {
  const digest = (e as { digest?: unknown } | null)?.digest;
  if (typeof digest !== "string" || !digest.startsWith("NEXT_REDIRECT;")) return null;
  return digest.split(";").slice(2, -2).join(";") || null;
}
