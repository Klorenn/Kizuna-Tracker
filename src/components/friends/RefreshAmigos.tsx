"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * BottomNav prefetches /amigos and the client router keeps that copy for up to 180 s.
 * A request that arrived after the prefetch would otherwise stay invisible.
 */
export function RefreshAmigos() {
  const router = useRouter();
  useEffect(() => {
    router.refresh();
  }, [router]);
  return null;
}
