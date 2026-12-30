import { supabase } from "../lib/supabase";

/**
 * What the web's data loaders get as `@/lib/supabase/server` inside the app (metro.config.js swaps it): the phone's own
 * client, signed in as the person, under the same row rules. So a loader in ../src/lib reads straight from the database.
 */
export const createServerClient = async () => supabase();
