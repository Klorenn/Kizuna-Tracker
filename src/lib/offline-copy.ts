/**
 * Short offline UX lines (español, tú). Banner + “needs network” for actions
 * the cycle-1 queues do not cover (foto, reacciones, pasos, etc.).
 */
export const OFFLINE_COPY = {
  /** Pill while the device has no connection. */
  bannerOffline:
    "Sin conexión. Puedes mirar las pantallas que ya abriste. Hábitos simples y sumas se guardan; las acciones que cambian datos pueden necesitar red.",
  /** Brief confirmation after the connection returns. */
  bannerOnline: "Conexión recuperada. Ya estás en línea.",
  /** Toast / inline when the person taps something we do not queue offline. */
  needsNetwork: "Esto necesita internet.",
} as const;
