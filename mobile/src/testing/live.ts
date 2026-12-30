import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Database } from "@/lib/supabase/database.types";

/** curl instead of fetch: React Native's jest setup replaces fetch. Development only, against the local stack. */
const curl = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const headers = new Headers(init.headers);
  const args = ["-sS", "-g", "-D", "-", ...(init.method === "HEAD" ? ["-I"] : ["-X", init.method ?? "GET"]), String(input), "--max-time", "20"];
  headers.forEach((v, k) => args.push("-H", `${k}: ${v}`));
  if (init.body) args.push("--data-binary", String(init.body));
  const out = execFileSync("curl", args, { maxBuffer: 50_000_000 }).toString("utf8");
  const cut = out.indexOf("\r\n\r\n");
  const lines = out.slice(0, cut).split("\r\n");
  const status = Number(lines[0].split(" ")[1]);
  const h = new Headers(lines.slice(1).map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()] as [string, string]));
  const body = out.slice(cut + 4);
  return { ok: status < 300, status, statusText: "", headers: h, text: async () => body, json: async () => JSON.parse(body) } as Response;
}) as typeof fetch;

/** Runs only with LIVE=1: `LIVE=1 npx jest src/amigos/live.test.ts`. */
if (process.env.LIVE) jest.setTimeout(40_000); // each read is a curl of its own
export const liveIt: jest.It = process.env.LIVE ? it : it.skip;

/** A client signed in on the LOCAL stack (never production) as `user_a`, `user_b` or any local account. */
export async function liveClient(email = "user_a@example.com", password = "kizuna-test-1"): Promise<{ client: SupabaseClient<Database>; userId: string }> {
  const key = /^NEXT_PUBLIC_SUPABASE_ANON_KEY="?([^"\n]+)/m.exec(readFileSync(join(__dirname, "../../../.env.local"), "utf8"))![1];
  const client = createClient<Database>("http://127.0.0.1:54321", key, { global: { fetch: curl }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) throw error ?? new Error("no session");
  return { client: client as unknown as SupabaseClient<Database>, userId: data.user.id };
}
