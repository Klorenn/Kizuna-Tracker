"use client";

import { ArrowDown, ArrowsDownUp, ArrowUp, Warning } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { moveHabit } from "@/app/(app)/habitos/actions";
import { movedAnnouncement, moveInList, type OrderItem } from "@/lib/habit-order";
import { safeAction } from "@/lib/safe-action";

const RETRY = "No pudimos cambiar el orden. Inténtalo de nuevo.";

/**
 * Hoy's habit rows with an "Ordenar" mode: each habit gets "Subir" / "Bajar" buttons (no drag needed,
 * keyboard and screen readers included). Optimistic: the list moves at once and goes back when the save
 * fails. "Listo" refreshes Hoy so the rows come back in the new order.
 */
export function OrderableHabits({
  items,
  initialOrdering = false,
  children,
}: {
  items: OrderItem[];
  initialOrdering?: boolean;
  children?: ReactNode;
}) {
  const router = useRouter();
  const [ordering, setOrdering] = useState(initialOrdering);
  const [list, setList] = useState(items);
  const [said, setSaid] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const [moved, setMoved] = useState(false);

  if (items.length < 2) return <>{children}</>;

  function move(id: string, dir: "up" | "down") {
    const before = list;
    const next = moveInList(list, id, dir);
    if (next === list) return;
    setList(next);
    setSaid(movedAnnouncement(next, id));
    setError(null);
    start(async () => {
      const call = await safeAction(() => moveHabit(id, dir));
      const r = call.ok ? call.value : call;
      if (!r.ok) {
        setList(before);
        setSaid("");
        setError(r.error || RETRY);
        return;
      }
      setMoved(true);
    });
  }

  function toggle() {
    if (ordering && moved) router.refresh();
    if (!ordering) setList(items);
    setMoved(false);
    setError(null);
    setOrdering(!ordering);
  }

  return (
    <>
      {ordering ? (
        <ol aria-label="Orden de tus hábitos" className="mt-1 divide-y divide-line">
          {list.map((h, i) => (
            <li key={h.id} className="flex min-h-14 items-center gap-2">
              <span className="w-6 shrink-0 font-mono text-[13px] text-muted">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-body text-ink">{h.name}</span>
              <button
                type="button"
                aria-label={`Subir ${h.name}`}
                disabled={i === 0 || busy}
                onClick={() => move(h.id, "up")}
                className="flex size-11 items-center justify-center rounded-md text-ink transition-colors duration-[120ms] hover:bg-field disabled:text-muted disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <ArrowUp size={20} weight="light" aria-hidden />
              </button>
              <button
                type="button"
                aria-label={`Bajar ${h.name}`}
                disabled={i === list.length - 1 || busy}
                onClick={() => move(h.id, "down")}
                className="flex size-11 items-center justify-center rounded-md text-ink transition-colors duration-[120ms] hover:bg-field disabled:text-muted disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <ArrowDown size={20} weight="light" aria-hidden />
              </button>
            </li>
          ))}
        </ol>
      ) : (
        children
      )}
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      {error ? (
        <p role="alert" className="flex items-start gap-1.5 pt-2 text-small text-ink">
          <Warning size={16} weight="light" className="mt-px shrink-0 text-alert" aria-hidden />
          {error}
        </p>
      ) : null}
      <div className="flex justify-end border-t border-line pt-1">
        <button
          type="button"
          aria-pressed={ordering}
          onClick={toggle}
          className="-mb-2 inline-flex min-h-11 items-center gap-1.5 px-1 text-small font-medium text-accent"
        >
          <ArrowsDownUp size={16} weight="light" aria-hidden />
          {ordering ? "Listo" : "Ordenar"}
        </button>
      </div>
    </>
  );
}
