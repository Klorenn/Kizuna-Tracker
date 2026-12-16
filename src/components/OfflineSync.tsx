"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { checkInOn, checkItem, uncheckItem, undoCheckIn } from "@/app/(app)/habitos/actions";
import { itemQueue, sendableItemAs } from "@/lib/item-queue";
import { isOffline, localDay, offlineQueue, sendableAs } from "@/lib/offline-queue";
import { Toast, useToast } from "./ui/Toast";

/**
 * Sends check-ins and steps made without a connection once it returns (and on opening the app with
 * some waiting). A change the server refuses, or one too old to save, is dropped and counted; if the
 * connection drops again the rest stay for the next try. Steps flush first (the last checked step
 * creates the habit's day check-in on the server).
 */
export function OfflineSync() {
  const router = useRouter();
  const [toast, showToast] = useToast();
  const busy = useRef(false);

  useEffect(() => {
    async function flush() {
      if (busy.current || isOffline()) return;
      const waitingItems = itemQueue.get();
      const waiting = offlineQueue.get();
      if (waitingItems.length === 0 && waiting.length === 0) return;
      busy.current = true;
      let saved = 0;
      let lost = 0;
      try {
        for (const entry of waitingItems) {
          if (!sendableItemAs(entry, localDay())) {
            itemQueue.remove(entry);
            lost += 1;
            continue;
          }
          let result: { ok: boolean };
          try {
            result = entry.op === "check" ? await checkItem(entry.itemId) : await uncheckItem(entry.itemId);
          } catch {
            // still no connection: keep this one and the rest
            break;
          }
          itemQueue.remove(entry);
          if (result.ok) saved += 1;
          else lost += 1;
        }
        for (const entry of offlineQueue.get()) {
          const when = sendableAs(entry, localDay());
          if (!when) {
            offlineQueue.remove(entry);
            lost += 1;
            continue;
          }
          let result: { ok: boolean };
          try {
            result = entry.op === "check" ? await checkInOn(entry.habitId, entry.day) : await undoCheckIn(entry.habitId, when);
          } catch {
            // still no connection: keep this one and the rest
            break;
          }
          offlineQueue.remove(entry);
          if (result.ok) saved += 1;
          else lost += 1;
        }
      } finally {
        busy.current = false;
      }
      if (saved + lost === 0) return;
      router.refresh();
      const savedCopy = saved === 1 ? "Se guardó 1 marca hecha sin conexión." : `Se guardaron ${saved} marcas hechas sin conexión.`;
      const lostCopy = lost === 1 ? "1 no se pudo guardar." : `${lost} no se pudieron guardar.`;
      showToast(saved > 0 && lost > 0 ? `${savedCopy} ${lostCopy}` : saved > 0 ? savedCopy : lostCopy);
    }
    void flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, [router, showToast]);

  return <Toast message={toast} />;
}
