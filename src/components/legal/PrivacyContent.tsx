import { LegalBody } from "@/components/LegalPage";
import { LEGAL } from "./legal-text";
import { legalSections } from "./legal-links";

export const PRIVACY_TITLE = LEGAL.privacidad.title;

/** Legal text without page chrome: shared by /legal/privacidad and the in-app sheet. */
export function PrivacyContent() {
  return <LegalBody updated={LEGAL.privacidad.updated} sections={legalSections(LEGAL.privacidad)} />;
}
