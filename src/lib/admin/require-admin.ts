import "server-only";
import { notFound, redirect } from "next/navigation";
import { isAdminUser } from "@/lib/client-errors/admin";
import { createServerClient } from "@/lib/supabase/server";

/**
 * Owner-only gate shared by every admin page and server action.
 * Signed out: send them to the login (with /admin as the post-login return, so the login that
 * appears when entering /admin leads back to the panel). Signed in but not an admin: the 404,
 * same as before, so the panel stays undiscoverable.
 */
export async function requireAdmin(): Promise<{ userId: string }> {
  const supabase = await createServerClient();
  const { data } = await supabase.auth.getUser();
  const id = data?.user?.id;
  if (!id) redirect("/login?next=/admin");
  if (!isAdminUser(id, process.env.ADMIN_USER_IDS)) notFound();
  return { userId: id };
}
