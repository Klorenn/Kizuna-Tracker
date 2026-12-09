import "server-only";
import { acknowledgePlaySubscription, shouldAcknowledge, type PlaySubscription } from "@/lib/google-play";

/** Best-effort: a failure is logged and never fails the caller (the client's finishTransaction is a second path). */
export async function acknowledgeIfPending(token: string, data: PlaySubscription): Promise<void> {
  if (!shouldAcknowledge(data)) return;
  try {
    await acknowledgePlaySubscription(token);
  } catch (error) {
    console.error("play acknowledge failed", error);
  }
}
