import { isOffline } from "@/lib/offline-queue";

/**
 * Short offline UX lines (español, tú). Banner + “needs network” for actions
 * the queues do not cover (foto, reacciones, logs tipados, etc.).
 */
export const OFFLINE_COPY = {
  /** Pill while the device has no connection. */
  bannerOffline:
    "Sin conexión. Puedes mirar las pantallas que ya abriste. Hábitos simples, pasos y sumas se guardan; las acciones que cambian datos pueden necesitar red.",
  /** Brief confirmation after the connection returns. */
  bannerOnline: "Conexión recuperada. Ya estás en línea.",
  /** Toast / inline when the person taps something we do not queue offline. */
  needsNetwork: "Esto necesita internet.",
} as const;

/**
 * If the device is offline, notifies with `needsNetwork` and returns false.
 * If online, returns true. Use before mutations that are not queued.
 */
export function assertOnline(notify: (message: string) => void): boolean {
  if (!isOffline()) return true;
  notify(OFFLINE_COPY.needsNetwork);
  return false;
}

/**
 * Runs `action` only when online; otherwise notifies and returns false.
 */
export function guardOnline(notify: (message: string) => void, action: () => void): boolean {
  if (!assertOnline(notify)) return false;
  action();
  return true;
}
