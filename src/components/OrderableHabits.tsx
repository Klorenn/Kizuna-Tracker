"use client";

import { ArrowDown, ArrowsDownUp, ArrowUp, Warning } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { moveHabit } from "@/app/(app)/habitos/actions";
import { focusAfterMove, movedAnnouncement, moveInList, type OrderItem } from "@/lib/habit-order";
import { assertOnline } from "@/lib/offline-copy";
import { safeAction } from "@/lib/safe-action";

const RETRY = "No pudimos cambiar el orden. Inténtalo de nuevo.";
// aria-disabled, never disabled: a disabled button drops keyboard focus mid-reorder
const ARROW =
  "flex size-11 items-center justify-center rounded-md text-ink transition-colors duration-[120ms] hover:bg-field aria-disabled:cursor-default aria-disabled:text-muted aria-disabled:opacity-40 aria-disabled:hover:bg-transparent";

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
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const [focusTo, setFocusTo] = useState<string | null>(null);

  // after a move the pressed button keeps focus, or hands it to its sibling once it reached its end
  useEffect(() => {
    if (!focusTo) return;
    buttons.current.get(focusTo)?.focus();
    setFocusTo(null);
  }, [focusTo, list]);

  if (items.length < 2) return <>{children}</>;

  function move(id: string, dir: "up" | "down") {
    if (busy) return;
    if (!assertOnline(setError)) return;
    const before = list;
    const next = moveInList(list, id, dir);
    if (next === list) return;
    setList(next);
    setFocusTo(`${id}:${focusAfterMove(list, id, dir)}`);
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

  function track(key: string, el: HTMLButtonElement | null) {
    if (el) buttons.current.set(key, el);
    else buttons.current.delete(key);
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
                aria-disabled={i === 0 || busy}
                ref={(el) => track(`${h.id}:up`, el)}
                onClick={() => move(h.id, "up")}
                className={ARROW}
              >
                <ArrowUp size={20} weight="light" aria-hidden />
              </button>
              <button
                type="button"
                aria-label={`Bajar ${h.name}`}
                aria-disabled={i === list.length - 1 || busy}
                ref={(el) => track(`${h.id}:down`, el)}
                onClick={() => move(h.id, "down")}
                className={ARROW}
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
