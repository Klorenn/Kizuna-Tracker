import { CaretLeft, CheckCircle, WarningCircle } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import type { ReactNode } from "react";
import { AdminNav, type AdminSection } from "@/components/admin/AdminNav";
import { formatUtc } from "@/lib/admin/format";
import { relativeTime, type Tone } from "@/lib/admin/view";

/** Page frame shared by every admin screen: tabs, then title + one-line description. */
export function AdminShell({
  current,
  title,
  description,
  back,
  aside,
  children,
}: {
  current: AdminSection;
  title: ReactNode;
  description?: ReactNode;
  back?: { href: string; label: string };
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-5 pb-10 pt-6">
      <AdminNav current={current} />
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1">
          {back ? (
            <Link href={back.href} className="-ml-1 flex h-11 w-fit items-center gap-1 pr-2 text-[17px] text-accent">
              <CaretLeft size={20} weight="light" aria-hidden />
              {back.label}
            </Link>
          ) : null}
          <h1 className="text-heading font-semibold break-words text-ink">{title}</h1>
          {description ? <p className="text-body text-pretty text-muted">{description}</p> : null}
        </div>
        {aside}
      </header>
      {children}
    </main>
  );
}

export function Panel({
  title,
  id,
  description,
  action,
  className = "",
  children,
}: {
  title?: string;
  id?: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={title ? id : undefined} className={`rounded-lg border border-line bg-surface p-4 shadow-card sm:p-5 ${className}`}>
      {title ? (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={id} className="text-[17px] font-semibold tracking-[-0.01em] text-ink">
              {title}
            </h2>
            {description ? <p className="mt-0.5 text-small text-muted">{description}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

const TONE: Record<Tone, string> = {
  accent: "bg-accent-soft text-accent",
  danger: "bg-alert-soft text-alert-text",
  outline: "border border-outline-strong text-ink",
  neutral: "bg-field text-muted",
};

/** Status pill. The label is always text; the dot only reinforces it. */
export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-label font-medium ${TONE[tone]}`}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

/** Error / success banner. Errors are role="alert", successes role="status". */
export function Alert({ tone, children, className = "" }: { tone: "error" | "success"; children: ReactNode; className?: string }) {
  const error = tone === "error";
  const Icon = error ? WarningCircle : CheckCircle;
  return (
    <p
      role={error ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-md border px-3.5 py-3 text-body text-pretty text-ink ${
        error ? "border-alert/40 bg-alert-soft" : "border-accent/30 bg-accent-soft"
      } ${className}`}
    >
      <Icon size={20} weight="fill" aria-hidden className={`mt-0.5 shrink-0 ${error ? "text-alert-text" : "text-accent"}`} />
      <span className={error ? "font-medium" : undefined}>{children}</span>
    </p>
  );
}

/** Quiet empty state: icon, one line, optional hint. */
export function Empty({ icon, title, hint }: { icon: ReactNode; title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-line px-4 py-8 text-center">
      <span aria-hidden className="flex size-11 items-center justify-center rounded-full bg-field text-muted">
        {icon}
      </span>
      <p className="text-body font-medium text-ink">{title}</p>
      {hint ? <p className="text-small text-pretty text-muted">{hint}</p> : null}
    </div>
  );
}

/** Link-chip filter row (GET links, no JS). Selected chips carry aria-current and a border, not only color. */
export function FilterChips({
  label,
  items,
}: {
  label: string;
  items: { key: string; href: string; label: string; active: boolean }[];
}) {
  return (
    <nav aria-label={label} className="-mx-5 overflow-x-auto px-5 [scrollbar-width:none]">
      <ul className="flex w-max gap-2">
        {items.map((i) => (
          <li key={i.key}>
            <Link
              href={i.href}
              aria-current={i.active ? "true" : undefined}
              className={`inline-flex h-9 items-center whitespace-nowrap rounded-full px-3.5 text-small font-medium transition-colors duration-[120ms] ${
                i.active ? "border-[1.5px] border-accent bg-accent-soft px-[12.5px] text-accent" : "bg-field text-ink hover:bg-line"
              }`}
            >
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Round letter avatar (admin lists never load user photos). */
export function Initial({ letter, size = "md" }: { letter: string; size?: "md" | "lg" }) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent ${
        size === "lg" ? "size-16 text-[26px]" : "size-10 text-[16px]"
      }`}
    >
      {letter}
    </span>
  );
}

/** Relative time ("hace 3 h") with the exact UTC timestamp as tooltip and machine value. */
export function When({ iso, now, className = "" }: { iso: string | null | undefined; now: number; className?: string }) {
  if (!iso) return <span className={className}>—</span>;
  return (
    <time dateTime={iso} title={formatUtc(iso)} className={className}>
      {relativeTime(iso, now)}
    </time>
  );
}

export function CapNote({ children }: { children: ReactNode }) {
  return <p className="text-small text-muted">{children}</p>;
}
