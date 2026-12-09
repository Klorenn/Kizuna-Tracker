import "server-only";
import { notFound } from "next/navigation";
import { isAdminUser } from "@/lib/client-errors/admin";
import { createServerClient } from "@/lib/supabase/server";

/** Owner-only gate shared by every admin page and server action. Anyone else, signed in or not, gets the 404. */
export async function requireAdmin(): Promise<{ userId: string }> {
  const supabase = await createServerClient();
  const { data } = await supabase.auth.getUser();
  const id = data?.user?.id;
  if (!id || !isAdminUser(id, process.env.ADMIN_USER_IDS)) notFound();
  return { userId: id };
}
