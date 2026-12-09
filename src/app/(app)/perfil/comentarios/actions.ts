"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { parseUa } from "@/lib/client-errors/payload";
import { feedbackErrorMessage, parseFeedbackInput } from "@/lib/feedback/feedback";
import { createServerClient } from "@/lib/supabase/server";

export type FeedbackFormState = { status: "idle" | "ok" | "error"; message?: string };

export async function submitFeedback(_prev: FeedbackFormState, formData: FormData): Promise<FeedbackFormState> {
  const parsed = parseFeedbackInput(formData.get("kind"), formData.get("body"));
  if (!parsed.ok) return { status: "error", message: parsed.error };

  const { uaKind, appVersion } = parseUa((await headers()).get("user-agent"));
  const supabase = await createServerClient();
  const args: { p_kind: string; p_body: string; p_client: string; p_release: string | null } = {
    p_kind: parsed.kind,
    p_body: parsed.body,
    p_client: uaKind,
    p_release: appVersion,
  };
  // the generated rpc type says `string`, but the column is nullable (browser clients have no release)
  const { error } = await supabase.rpc("submit_feedback", args as typeof args & { p_release: string });
  if (error) return { status: "error", message: feedbackErrorMessage(error.message) };

  revalidatePath("/perfil/comentarios");
  return { status: "ok", message: "¡Gracias! Lo recibimos." };
}
