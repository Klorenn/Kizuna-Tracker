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
