import { loadViewerProfile, type ViewerProfile } from "@/lib/viewer";
import { useSaved, type Client, type Saved } from "./use-saved";

/** The signed-in person's profile row; a deleted or missing profile is an error, as on the web. */
export async function loadMe(client: Client, userId: string): Promise<ViewerProfile> {
  const me = await loadViewerProfile(client as never, userId);
  if (!me) throw new Error("no profile");
  return me;
}

/** Who is using the app (timezone, handle, avatar). Saved, so it is there without network. */
export const useViewer = (): Saved<ViewerProfile> => useSaved(["viewer"], loadMe);
