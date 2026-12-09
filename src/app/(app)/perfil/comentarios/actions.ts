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
  const { error } = await supabase.rpc("submit_feedback", {
    p_kind: parsed.kind,
    p_body: parsed.body,
    p_client: uaKind,
    p_release: appVersion as string,
  });
  if (error) return { status: "error", message: feedbackErrorMessage(error.message) };

  revalidatePath("/perfil/comentarios");
  return { status: "ok", message: "¡Gracias! Lo recibimos." };
}
