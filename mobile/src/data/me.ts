import { env } from "../lib/env";
import { useSaved, type Client } from "./use-saved";

async function loadAdmin(client: Client): Promise<{ admin: boolean }> {
  const token = (await client.auth.getSession()).data.session?.access_token;
  const res = await fetch(`${env().apiUrl}/api/m/me`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`me ${res.status}`);
  return { admin: ((await res.json()) as { admin?: boolean }).admin === true };
}

/** Whether this account owns the app (admin panel row, passes maintenance). False until known. */
export const useIsAdmin = (): boolean => useSaved(["me-admin"], loadAdmin).data?.admin ?? false;
