"use client";

import { usePathname } from "next/navigation";
import { AdminNavList, type AdminAttention } from "@/components/admin/AdminNav";
import { adminSectionFor } from "@/lib/admin/nav";

/** The layout persists across admin pages, so the lit section comes from the URL on the client. */
export function AdminNavActive({ variant, attention }: { variant: "sidebar" | "tabs"; attention?: AdminAttention }) {
  return <AdminNavList current={adminSectionFor(usePathname())} variant={variant} attention={attention} />;
}
