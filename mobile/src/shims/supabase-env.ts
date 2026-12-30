import { env } from "../lib/env";

/** `@/lib/supabase/env` inside the app: the same names, from the app's own config. */
export const supabaseUrl = (): string | null => env().supabaseUrl;
export const supabaseRenderUrl = supabaseUrl;
export const supabasePublicKey = (): string | null => env().supabaseAnonKey;
export const supabasePublicConfig = () => ({ url: env().supabaseUrl, key: env().supabaseAnonKey });
