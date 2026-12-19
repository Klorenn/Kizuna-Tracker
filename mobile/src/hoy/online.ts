/** NetInfo fields Hoy uses. `isInternetReachable` is missing in some test doubles. */
export type HoyNetState = {
  isConnected: boolean | null;
  isInternetReachable?: boolean | null;
};

/**
 * `false` when the phone has no link, or the link cannot reach the internet.
 * `true` when there is a connection. `null` while NetInfo has not decided yet.
 * A reachable flag of `null` does not override a live connection: that check starts unknown.
 */
export function hoyLink(state: HoyNetState): boolean | null {
  if (state.isConnected === false || state.isInternetReachable === false) return false;
  if (state.isConnected === true) return true;
  return null;
}
