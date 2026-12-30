import { QueryClient } from "@tanstack/react-query";

/** How long a screen's saved copy lasts. Old data with its date beats an empty screen; a week without opening it is enough. */
export const CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
/** Coming back to a screen sooner than this shows the copy and asks nothing. */
export const FRESH_MS = 30_000;

/** Reads only: every write of the app goes through its own RPC or Hoy's queue. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      // the saved copy first; the network is tried after, and a failure keeps the copy
      queries: { networkMode: "offlineFirst", gcTime: CACHE_MAX_AGE, staleTime: FRESH_MS, retry: 2, refetchOnReconnect: true, refetchOnWindowFocus: true },
    },
  });
}
