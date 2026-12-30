import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { File } from "expo-file-system";
import type { Actions } from "@/app/api/m/action/registry";
import { env } from "../lib/env";
import { supabase } from "../lib/supabase";

/** A picked photo as an action argument (the web passes a `File`). */
export type UploadFile = { uri: string; name: string; type: string };
export const file = (f: UploadFile): never => ({ $file: f }) as never;
/** A `FormData` argument. */
export const form = (fields: Record<string, string | UploadFile>): never =>
  ({ $form: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, typeof v === "string" ? v : { $file: v }])) }) as never;

export class ActionError extends Error {
  constructor(
    readonly kind: "offline" | "session" | "server",
    message: string,
  ) {
    super(message);
  }
}
export const NEEDS_NET = "Esto necesita internet. Inténtalo de nuevo con conexión.";
const TROUBLE = "No pudimos conectar. Inténtalo de nuevo en unos minutos.";
const SIGN_IN = "Inicia sesión para continuar.";
const TIMEOUT_MS = 20_000;

/** The action ended in a `redirect()`: the caller decides where to go (usually `openPath`). */
export class ActionRedirect extends Error {
  constructor(readonly path: string) {
    super(`redirect ${path}`);
  }
}

function pack(args: unknown[]): { args: unknown[]; files: UploadFile[] } {
  const files: UploadFile[] = [];
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== "object") return v;
    const o = v as Record<string, unknown>;
    if (o.$file && typeof o.$file === "object") {
      files.push(o.$file as UploadFile);
      return { $file: `f${files.length - 1}` };
    }
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, walk(x)]));
  };
  // a trailing undefined must stay "not given", not become null
  const list = [...args];
  while (list.length && list[list.length - 1] === undefined) list.pop();
  return { args: list.map(walk), files };
}

const signedOut = (v: unknown) =>
  typeof v === "object" && v !== null && (v as { ok?: unknown }).ok === false && (v as { error?: unknown }).error === SIGN_IN;

/**
 * One write: runs a server action of the web as the signed-in person. A session closed from another device keeps a token
 * that still looks valid here, and only the write finds out: it is renewed and tried once more. When it cannot be
 * renewed, the auth client drops the session and the gate takes the person to sign in.
 */
export async function callAction(name: string, args: unknown[], fetcher: typeof fetch = fetch): Promise<unknown> {
  const lost = (e: unknown) => e instanceof ActionError && e.kind === "session";
  try {
    const value = await send(name, args, fetcher);
    if (!signedOut(value)) return value;
  } catch (e) {
    if (!lost(e)) throw e;
  }
  const { data, error } = await supabase().auth.refreshSession();
  if (!data.session) {
    if (error && isAuthRetryableFetchError(error)) throw new ActionError("offline", NEEDS_NET);
    await supabase().auth.signOut({ scope: "local" });
    throw new ActionError("session", SIGN_IN);
  }
  return send(name, args, fetcher);
}

async function send(name: string, args: unknown[], fetcher: typeof fetch): Promise<unknown> {
  const { data } = await supabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ActionError("session", SIGN_IN);
  const packed = pack(args);
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  let body: BodyInit;
  if (packed.files.length) {
    const f = new FormData();
    f.append("name", name);
    f.append("args", JSON.stringify(packed.args));
    // Expo's fetch reads a part through `bytes()`; it refuses React Native's own { uri } files
    packed.files.forEach((x, i) => f.append(`f${i}`, { name: x.name, type: x.type, bytes: () => new File(x.uri).bytes() } as unknown as Blob));
    body = f;
  } else {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify({ name, args: packed.args });
  }
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), packed.files.length ? TIMEOUT_MS * 3 : TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetcher(`${env().apiUrl}/api/m/action`, { method: "POST", headers, body, signal: stop.signal });
  } catch {
    throw new ActionError("offline", NEEDS_NET);
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401) throw new ActionError("session", SIGN_IN);
  const answer = (await res.json().catch(() => null)) as { ok?: boolean; value?: unknown; redirect?: string } | null;
  if (!res.ok || !answer?.ok) throw new ActionError("server", TROUBLE);
  if (typeof answer.redirect === "string") throw new ActionRedirect(answer.redirect);
  return answer.value;
}

type Remote = { [G in keyof Actions]: Actions[G] };

/**
 * The web's server actions, typed: `await actions.habitos.archiveHabit(id)`. Prefer `useAction`, which also handles
 * the pending state, the messages and the refresh.
 */
export const actions = new Proxy({} as Remote, {
  get: (_t, group: string) =>
    new Proxy({}, { get: (_g, fn: string) => (...args: unknown[]) => callAction(`${group}.${fn}`, args) }),
});
