import { isOffline } from "@/lib/offline-queue";

/**
 * Short offline UX lines (español, tú). Banner + “needs network” for actions
 * the queues do not cover (foto, reacciones, logs tipados, etc.).
 */
export const OFFLINE_COPY = {
  /** Pill while the device has no connection (~1 line). */
  bannerOffline:
    "Sin conexión. Puedes mirar lo ya abierto; marcas, pasos, sumas y fotos pendientes se guardan.",
  /** Brief confirmation after the connection returns. */
  bannerOnline: "Conexión recuperada. Ya estás en línea.",
  /** Toast / inline when the person taps something we do not queue offline. */
  needsNetwork: "Esto necesita internet.",
} as const;

/** Hoy: how many check-ins / pasos / sumas wait to sync. Empty string when none. */
export function pendingSyncCopy(count: number): string {
  if (count <= 0) return "";
  if (count === 1) return "1 cambio se enviará al volver la señal.";
  return `${count} cambios se enviarán al volver la señal.`;
}

/**
 * Hoy: photo habits marked offline (not auto-flushed — need a real photo with network).
 * Empty string when none.
 */
export function pendingPhotoCopy(count: number): string {
  if (count <= 0) return "";
  if (count === 1) return "1 foto pendiente: tómala cuando vuelva la señal.";
  return `${count} fotos pendientes: tómalas cuando vuelva la señal.`;
}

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
