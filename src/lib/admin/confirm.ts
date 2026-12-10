/** Two-step confirm for destructive admin forms: closed -> open (focus confirm) -> closed (focus back on the trigger). */
export type ConfirmState = { open: boolean; focus: "confirm" | "trigger" | null };
export type ConfirmEvent = "open" | "cancel" | "escape";

export function confirmStep(state: ConfirmState, event: ConfirmEvent): ConfirmState {
  if (event === "open") return { open: true, focus: "confirm" };
  if (!state.open) return state;
  return { open: false, focus: "trigger" };
}
