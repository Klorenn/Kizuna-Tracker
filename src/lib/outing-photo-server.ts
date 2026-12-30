import "server-only";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { saveOutingPhoto } from "@/lib/outing-photo";
import { signOutingPhotos } from "@/lib/outing-photo-urls";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";

export const OUTING_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One photo for an outing (multipart, field `file`). The web route signs in by cookie, the app's by bearer. */
export async function handleOutingPhoto(request: Request, id: string, authenticate: () => Promise<string | null>): Promise<NextResponse> {
  if (!OUTING_ID.test(id)) return NextResponse.json({ status: 404, error: "No encontramos esa salida." }, { status: 404 });
  const userId = await authenticate();
  if (!userId) return NextResponse.json({ status: 401, error: "Inicia sesión para continuar." }, { status: 401 });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ status: 400, error: "Solicitud no válida." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ status: 400, error: "Falta la foto." }, { status: 400 });
  const admin = createAdminClient();
  const result = await saveOutingPhoto(
    {
      upload: async (path, bytes) => {
        const { error } = await admin.storage.from("outing-photos").upload(path, bytes, {
          contentType: "image/jpeg",
          upsert: true,
        });
        if (error) throw new Error(error.message);
      },
      setPhoto: async (owner, outingId, path) => {
        const { error } = await admin.rpc("set_outing_photo", {
          p_user_id: owner,
          p_outing_id: outingId,
          p_path: path,
        });
        if (error) throw new Error(error.message);
      },
      remove: async (path) => {
        await admin.storage.from("outing-photos").remove([path]);
      },
    },
    userId.toLowerCase(),
    id.toLowerCase(),
    { bytes: await file.arrayBuffer(), type: file.type, size: file.size },
  );
  return NextResponse.json(result, { status: result.status });
}

/** Outing id -> photo URL good for five minutes. `supabase` is the person's own client: it decides what they may see. */
export function signedOutingPhotos(supabase: SupabaseClient<Database>, ids: string[]): Promise<Map<string, string>> {
  return signOutingPhotos(
    {
      photoPath: async (id) => {
        const { data, error } = await supabase.rpc("outing_photo_path", { p_id: id });
        return error || typeof data !== "string" ? null : data;
      },
      signMany: async (paths) => {
        const { data, error } = await createAdminClient().storage.from("outing-photos").createSignedUrls(paths, 300);
        if (error) throw error;
        return (data ?? []).map((row) => ({ path: row.path, signedUrl: row.error ? null : row.signedUrl }));
      },
    },
    ids,
  );
}
