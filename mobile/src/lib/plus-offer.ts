import type { ProductSubscription, SubscriptionOffer } from "expo-iap";

export const PLUS_PRODUCT_ID = "kizuna_plus";
export type PlusPlan = "monthly" | "annual";

export function offerForPlan(subscription: ProductSubscription | undefined, plan: PlusPlan): SubscriptionOffer | undefined {
  const offers = (subscription?.subscriptionOffers ?? []).filter(
    (offer) => offer.basePlanIdAndroid === plan && offer.offerTokenAndroid,
  );
  const trialOffer = offers.find((offer) =>
    offer.pricingPhasesAndroid?.pricingPhaseList.some(
      (phase) => phase.priceAmountMicros === "0" && phase.billingPeriod === "P1M",
    ),
  );
  if (trialOffer) return trialOffer;
  return offers.find((offer) => {
    const phases = offer.pricingPhasesAndroid?.pricingPhaseList ?? [];
    return phases.length === 1 && phases[0].priceAmountMicros !== "0";
  }) ?? offers[0];
}

/** The paid phase of an offer (after any free trial), as micros + currency. */
function regularPhase(offer: SubscriptionOffer | undefined): { micros: number; currency: string } | null {
  const phases = offer?.pricingPhasesAndroid?.pricingPhaseList ?? [];
  const phase = [...phases].reverse().find((p) => p.priceAmountMicros !== "0");
  const micros = Number(phase?.priceAmountMicros ?? "");
  if (!phase || !Number.isFinite(micros) || micros <= 0) return null;
  return { micros, currency: phase.priceCurrencyCode || "CLP" };
}

export type PlanComparison = { savingsPct: number; annualPerMonth: string };

/**
 * Annual vs monthly, in the money Play actually charges: how much less the year costs than
 * 12 monthly payments, and what the year works out to per month. Null until both regular
 * prices are known (never a made-up discount).
 */
export function planComparison(
  monthlyOffer: SubscriptionOffer | undefined,
  annualOffer: SubscriptionOffer | undefined,
): PlanComparison | null {
  const monthly = regularPhase(monthlyOffer);
  const annual = regularPhase(annualOffer);
  if (!monthly || !annual) return null;
  const yearAtMonthlyRate = monthly.micros * 12;
  if (annual.micros >= yearAtMonthlyRate) return null;
  const savingsPct = Math.round((1 - annual.micros / yearAtMonthlyRate) * 100);
  if (savingsPct <= 0) return null;
  let annualPerMonth = "";
  try {
    annualPerMonth = new Intl.NumberFormat("es-CL", { style: "currency", currency: annual.currency }).format(
      annual.micros / 1_000_000 / 12,
    );
  } catch {
    annualPerMonth = "";
  }
  return { savingsPct, annualPerMonth };
}

export function priceCopy(offer: SubscriptionOffer | undefined, plan: PlusPlan) {
  const phases = offer?.pricingPhasesAndroid?.pricingPhaseList ?? [];
  const trial = phases.some((phase) => phase.priceAmountMicros === "0" && phase.billingPeriod === "P1M");
  const regular = [...phases].reverse().find((phase) => phase.priceAmountMicros !== "0");
  const price = regular?.formattedPrice ?? offer?.displayPrice;
  if (!price) return "El precio se mostrará en Google Play antes de confirmar.";
  const period = plan === "monthly" ? "mes" : "año";
  return trial
    ? `1 mes gratis. Después, ${price} cada ${period}. La suscripción se renueva automáticamente; puedes cancelarla cuando quieras en Google Play.`
    : `${price} cada ${period}. Se renueva automáticamente; puedes cancelarla cuando quieras en Google Play.`;
}
