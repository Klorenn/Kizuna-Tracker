import { AsyncLocalStorage } from "node:async_hooks";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

type Client = SupabaseClient<Database>;

/**
 * The native app calls the web's own server actions (/api/m/action). There the caller is a bearer JWT, not cookies: while
 * one of those actions runs, `createServerClient()` answers with the client stored here. Nothing outside `runWithClient`
 * ever sees it, so a normal web request keeps reading its cookies.
 */
const store = new AsyncLocalStorage<Client>();

export const requestClient = (): Client | undefined => store.getStore();
export const runWithClient = <T>(client: Client, run: () => Promise<T>): Promise<T> => store.run(client, run);
