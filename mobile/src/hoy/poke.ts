let poke: (() => void) | null = null;

/** HoySync registers the refresh. Other screens ask without importing the flush. */
export function setHoyPoke(next: (() => void) | null): void {
  poke = next;
}

/** Ask HoySync to flush and rewrite the snapshot, if the phone is online. */
export function pokeHoySync(): void {
  poke?.();
}
