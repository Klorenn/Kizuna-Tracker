import { LegalBody } from "@/components/LegalPage";
import { LEGAL } from "./legal-text";
import { legalSections } from "./legal-links";

export const TERMS_TITLE = LEGAL.terminos.title;

/** Legal text without page chrome: shared by /legal/terminos and the in-app sheet. */
export function TermsContent() {
  return <LegalBody updated={LEGAL.terminos.updated} sections={legalSections(LEGAL.terminos)} />;
}
