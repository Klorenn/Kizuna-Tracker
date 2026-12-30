export type LogoutDeps = {
  /** DELETE /api/m/push-token: needs the session, so it goes first */
  unregisterPush(): Promise<void>;
  /** the background sync: it must not run for an account that left */
  stopBackground(): Promise<void>;
  /** Notifications scheduled on this device */
  cancelScheduled(): Promise<void>;
  /** every session of the account (global), then this device (local) */
  signOut(): Promise<void>;
  clearPersisted(): void;
  clearAuthStore(): Promise<void>;
  goToLogin(): void;
};

/**
 * The one logout sequence. Every step is best effort: whatever fails, the next ones still run and the user always
 * lands on the login screen. Calling it twice at once runs it once.
 */
export function createLogout(d: LogoutDeps): () => Promise<void> {
  let running: Promise<void> | null = null;
  const attempt = async (step: () => unknown) => {
    try {
      await step();
    } catch {
      // best effort
    }
  };
  return () =>
    (running ??= (async () => {
      await attempt(d.stopBackground);
      await attempt(d.unregisterPush);
      await attempt(d.cancelScheduled);
      await attempt(d.signOut);
      await attempt(d.clearPersisted);
      await attempt(d.clearAuthStore);
      d.goToLogin();
      running = null;
    })());
}

type AuthLike = { signOut(opts: { scope: "global" | "local" }): Promise<{ error: unknown }> };

/**
 * Global: also ends the web sessions that older versions of the app opened, and the account's other devices. If that fails
 * (offline) this device is still cleared locally.
 */
export async function signOutEverywhere(auth: AuthLike): Promise<void> {
  try {
    const { error } = await auth.signOut({ scope: "global" });
    if (!error) {
      await auth.signOut({ scope: "local" });
      return;
    }
  } catch {
    // fall through to the local sign-out
  }
  await auth.signOut({ scope: "local" });
}
