import { publicSettingsFrom, type PublicSettings } from "@/lib/app-settings";
import { useSaved, type Client } from "./use-saved";

async function loadSettings(client: Client): Promise<PublicSettings> {
  const { data, error } = await client.rpc("get_app_settings");
  if (error) throw new Error(error.message);
  return publicSettingsFrom(data);
}

/** The owner's switches: announcement, maintenance. Undefined (not read yet) means neither. */
export const useAppSettings = () => useSaved(["app-settings"], loadSettings).data;
