import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { createBearerClient } from "./bearer";
import { supabasePublicConfig } from "./env";

type Client = SupabaseClient<Database>;

/** A client acting as the JWT's owner, whose `auth` reads (`getUser`, `getClaims`, `getSession`) answer for that JWT. */
export function createActionClient(jwt: string): Client {
  const client = createBearerClient(jwt) as unknown as Client;
  const auth = client.auth;
  const getUser = auth.getUser.bind(auth);
  const getClaims = auth.getClaims.bind(auth);
  auth.getUser = () => getUser(jwt);
  auth.getClaims = ((_jwt?: string, options?: Parameters<typeof getClaims>[1]) => getClaims(jwt, options)) as typeof auth.getClaims;
  auth.getSession = (async () => ({ data: { session: { access_token: jwt } }, error: null })) as unknown as typeof auth.getSession;
  return client;
}

/** A signed-out client that keeps in memory the session an action opens (sign-up, password recovery), to hand to the app. */
export function createGuestClient(): Client {
  const config = supabasePublicConfig();
  if (!config) throw new Error("Supabase public configuration is missing");
  return createClient<Database>(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }) as unknown as Client;
}
