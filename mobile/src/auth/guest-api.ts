import { env } from "../lib/env";
import { supabase } from "../lib/supabase";
import { OFFLINE_ERROR, type LoginSession } from "./login-client";

/** Same words as the web's `safeAction`. */
export const CONNECTION_ERROR = "No pudimos conectar. Inténtalo de nuevo en unos minutos.";
export type GuestAnswer<T> = { ok: true; value: T | null; redirect: string | null; session: LoginSession | null } | { ok: false; error: string };

/** One of the web's signed-out actions: POST /api/m/auth/{signup,recover}. */
export async function guestRequest<T>(path: "signup" | "recover", body: object, fetcher: typeof fetch = fetch): Promise<GuestAnswer<T>> {
  let res: Response;
  try {
    res = await fetcher(`${env().apiUrl}/api/m/auth/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    return { ok: false, error: OFFLINE_ERROR };
  }
  const answer = (await res.json().catch(() => null)) as GuestAnswer<T> | null;
  return res.ok && answer?.ok ? answer : { ok: false, error: CONNECTION_ERROR };
}

/** Keeps the session an answer brought; false when the phone could not. */
export async function openSession({ access_token, refresh_token }: LoginSession): Promise<boolean> {
  return !(await supabase().auth.setSession({ access_token, refresh_token })).error;
}
