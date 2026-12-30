import Link from "next/link";
import { Fragment } from "react";
import type { LegalSection } from "@/components/LegalPage";
import { linkParts, type LegalText } from "./legal-text";

const linkClass = "text-accent underline underline-offset-4";

/** The sections with their links as elements. */
export function legalSections({ sections }: LegalText): LegalSection[] {
  return sections.map((s) => ({
    title: s.title,
    body: s.body.map((p) => {
      const parts = linkParts(p);
      if (parts.length === 1) return p;
      return parts.map((x, i) =>
        typeof x === "string" ? <Fragment key={i}>{x}</Fragment> : x.href.startsWith("/") ? <Link key={i} href={x.href} className={linkClass}>{x.text}</Link> : <a key={i} href={x.href} className={linkClass}>{x.text}</a>,
      );
    }),
  }));
}
