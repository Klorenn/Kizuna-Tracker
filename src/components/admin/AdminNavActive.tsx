"use client";

import { usePathname } from "next/navigation";
import { AdminNavList } from "@/components/admin/AdminNav";
import { adminSectionFor } from "@/lib/admin/nav";

/** The layout persists across admin pages, so the lit section comes from the URL on the client. */
export function AdminNavActive({ variant }: { variant: "sidebar" | "tabs" }) {
  return <AdminNavList current={adminSectionFor(usePathname())} variant={variant} />;
}
