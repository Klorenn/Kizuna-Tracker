import { ArrowCounterClockwise, ArrowUUpLeft, EyeSlash, GearSix, Gift, Prohibit, Lightning, Trash } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import type { ReactNode } from "react";
import { When } from "@/components/admin/ui";
import { ACTION_LABEL, barPercent, type AdminAction } from "@/lib/admin/stats";
import { dayTick } from "@/lib/admin/view";

/** KPI tile: icon, label, big mono number, optional hint. A link when `href` is set. */
export function StatTile({
  icon,
  label,
  value,
  hint,
  href,
  attention = false,
  wide = false,
}: {
  icon: ReactNode;
  label: string;
  value: number;
  hint?: string;
  href?: string;
  /** Something to look at: the icon and hint switch to the alert color (the hint text says why). */
  attention?: boolean;
  /** Full-width row: number on the right, so a phone can scan the queue without a stack of tiles. */
  wide?: boolean;
}) {
  const iconBox = (
    <span
      aria-hidden
      className={`flex size-9 shrink-0 items-center justify-center rounded-[10px] ${
        attention ? "bg-alert-soft text-alert-text" : "bg-accent-soft text-accent"
      }`}
    >
      {icon}
    </span>
  );
  const body = wide ? (
    <div className="flex items-center gap-3">
      {iconBox}
      <div className="min-w-0 flex-1">
        <p className="text-body font-medium text-ink">{label}</p>
        {hint ? <p className={`text-small ${attention ? "font-medium text-alert-text" : "text-muted"}`}>{hint}</p> : null}
      </div>
      <p className="text-[28px] font-semibold tabular-nums leading-none tracking-[-0.02em] text-ink">{value.toLocaleString("es")}</p>
    </div>
  ) : (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[32px] font-semibold tabular-nums leading-none tracking-[-0.02em] text-ink">{value.toLocaleString("es")}</p>
        {iconBox}
      </div>
      <p className="mt-2 text-small font-medium leading-snug text-ink">{label}</p>
      {hint ? <p className={`mt-0.5 text-small ${attention ? "font-medium text-alert-text" : "text-muted"}`}>{hint}</p> : null}
    </>
  );
  const box = "block h-full rounded-lg border border-line bg-surface p-4 shadow-card";
  return href ? (
    <Link href={href} className={`${box} transition-colors duration-[120ms] hover:border-accent/40`}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

const PLOT = 120;

/** One accent bar per day, value on top, weekday + day of month below. Plain HTML; the whole chart reads as one image label. */
export function CheckinChart({ days }: { days: { date: string; count: number }[] }) {
  const max = Math.max(0, ...days.map((d) => d.count));
  if (days.length === 0 || max === 0) {
    return <p className="text-small text-muted">Ningún check-in en estos días.</p>;
  }
  const ticks = days.map((d) => ({ ...d, tick: dayTick(d.date) }));
  return (
    <div
      role="img"
      aria-label={`Check-ins por día: ${ticks.map((d) => `${d.tick.long}, ${d.count}`).join("; ")}`}
      className="-mx-4 flex w-[calc(100%+2rem)] items-end gap-1 overflow-x-auto px-4 [scrollbar-width:none] sm:gap-2 [&::-webkit-scrollbar]:hidden"
    >
      {ticks.map((d, i) => {
        const pct = barPercent(d.count, max);
        const last = i === ticks.length - 1;
        return (
          <div key={d.date} aria-hidden title={`${d.tick.long}: ${d.count}`} className="flex min-w-9 flex-1 flex-col items-center gap-1">
            <span className="h-4 font-mono text-[11px] leading-4 text-muted sm:text-[12px]">
              {d.count > 0 ? d.count : ""}
            </span>
            <div className="flex w-full items-end justify-center" style={{ height: PLOT }}>
              {d.count > 0 ? (
                <div
                  className={`w-full max-w-7 rounded-t-[4px] ${last ? "bg-accent" : "bg-heat-2"}`}
                  style={{ height: `${Math.max(2, pct)}%` }}
                />
              ) : null}
            </div>
            <div className="h-px w-full bg-line" />
            <span className={`font-mono text-[11px] leading-4 sm:text-[12px] ${last ? "font-semibold text-ink" : "text-muted"}`}>
              {d.tick.day}
            </span>
            <span className="text-[10px] leading-3 text-muted sm:text-[11px]">{d.tick.weekday}</span>
          </div>
        );
      })}
    </div>
  );
}

const ACTION_ICON: Record<AdminAction, ReactNode> = {
  grant_plus: <Gift size={16} weight="fill" />,
  revoke_plus: <ArrowCounterClockwise size={16} weight="bold" />,
  suspend: <Prohibit size={16} weight="bold" />,
  unsuspend: <ArrowUUpLeft size={16} weight="bold" />,
  delete_habit: <Trash size={16} weight="bold" />,
  delete_checkin: <Trash size={16} weight="bold" />,
  update_settings: <GearSix size={16} weight="fill" />,
  set_discoverable: <EyeSlash size={16} weight="bold" />,
  set_hidden: <EyeSlash size={16} weight="bold" />,
};

export type TimelineItem = {
  id: string;
  action: string;
  created_at: string;
  detail?: unknown;
  target?: { id: string; username: string | null } | null;
};

/** Vertical timeline of audit rows: icon, readable label, target link, detail, relative time. */
export function ActionTimeline({ items, now }: { items: TimelineItem[]; now: number }) {
  return (
    <ol className="flex flex-col">
      {items.map((a, i) => {
        const known = Object.hasOwn(ACTION_LABEL, a.action);
        const danger = a.action === "suspend";
        const detail = a.detail ? (typeof a.detail === "string" ? a.detail : JSON.stringify(a.detail)) : null;
        return (
          <li key={a.id} className="relative flex gap-3 pb-4 last:pb-0">
            {i < items.length - 1 ? <span aria-hidden className="absolute bottom-0 left-[15px] top-8 w-px bg-line" /> : null}
            <span
              aria-hidden
              className={`flex size-8 shrink-0 items-center justify-center rounded-full ${
                danger ? "bg-alert-soft text-alert-text" : "bg-accent-soft text-accent"
              }`}
            >
              {known ? ACTION_ICON[a.action as AdminAction] : <Lightning size={16} weight="fill" />}
            </span>
            <div className="min-w-0 flex-1 pt-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="text-body text-ink">
                  <span className="font-semibold">{known ? ACTION_LABEL[a.action as AdminAction] : a.action}</span>
                  {a.target && a.action !== "update_settings" ? (
                    <>
                      {" a "}
                      <Link href={`/admin/usuarios/${a.target.id}`} className="font-medium text-accent underline-offset-2 hover:underline">
                        @{a.target.username ?? "desconocido"}
                      </Link>
                    </>
                  ) : null}
                </p>
                <When iso={a.created_at} now={now} className="shrink-0 text-small text-muted" />
              </div>
              {detail ? <p className="mt-0.5 break-words text-small text-muted">{detail}</p> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
