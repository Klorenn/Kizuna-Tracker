"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { handleOfflineShellClick, isShellOnline } from "@/lib/offline-nav";

type Props = ComponentProps<typeof Link>;

/**
 * Like Next Link, but offline it does a document navigation so the service worker
 * shell cache (mode=navigate) can serve the last HTML copy.
 */
export function OfflineLink({ href, onClick, ...props }: Props) {
  return (
    <Link
      href={href}
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        if (typeof href !== "string") return;
        handleOfflineShellClick(event, href, isShellOnline(navigator.onLine));
      }}
    />
  );
}
