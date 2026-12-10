/** The "Darle un empujón" button: `available` (a habit you can see is pending today), `sent` (already today), `none`. */
export type NudgeState = "available" | "sent" | "none";

/** The nudge_state answer; anything else (a failed read) hides the button. */
export function nudgeStateOf(v: unknown): NudgeState {
  return v === "available" || v === "sent" ? v : "none";
}
