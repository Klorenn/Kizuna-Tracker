import type { ComponentProps, ReactNode } from "react";
import { OfflineLink } from "@/components/OfflineLink";

type Variant = "primary" | "secondary" | "ghost";

const base =
  "inline-flex h-12 min-w-12 w-full items-center justify-center gap-2 rounded-md px-5 text-body font-medium select-none transition-[color,background-color,border-color,transform] duration-[120ms] ease-[cubic-bezier(.2,0,0,1)] active:scale-[0.98] motion-reduce:active:scale-100 disabled:active:scale-100 disabled:cursor-not-allowed disabled:border-transparent disabled:bg-ink-soft disabled:text-muted";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover",
  secondary:
    "border border-outline-strong bg-surface text-ink hover:bg-field",
  ghost: "text-accent hover:bg-accent-soft",
};

/** Which translucent treatment a variant gets with the "cristal" surface (globals.css); ghost has no fill. */
const glass = (v: Variant) => (v === "primary" ? "accent" : v === "secondary" ? "" : undefined);

export function Button({
  variant = "primary",
  className = "",
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return (
    <button
      type={type}
      data-glass={glass(variant)}
      className={`${base} ${variants[variant]} ${className}`}
      {...props}
    />
  );
}

export function ButtonLink({
  variant = "primary",
  className = "",
  href,
  children,
}: {
  variant?: Variant;
  className?: string;
  href: string;
  children: ReactNode;
}) {
  return (
    <OfflineLink href={href} data-glass={glass(variant)} className={`${base} ${variants[variant]} ${className}`}>
      {children}
    </OfflineLink>
  );
}
