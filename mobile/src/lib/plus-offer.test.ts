import { offerForPlan, planComparison, priceCopy, PLUS_PRODUCT_ID, type PlusPlan } from "./plus-offer";
import type { ProductSubscription, SubscriptionOffer } from "expo-iap";

const makeOffer = (overrides: Partial<SubscriptionOffer> = {}) => ({
  id: "free-month",
  basePlanIdAndroid: "monthly",
  offerTokenAndroid: "token-monthly",
  displayPrice: "$4.990",
  price: 4990,
  type: "introductory",
  pricingPhasesAndroid: {
    pricingPhaseList: [
      { priceAmountMicros: "0", billingPeriod: "P1M", formattedPrice: "Gratis", billingCycleCount: 1, priceCurrencyCode: "CLP", recurrenceMode: 2 },
      { priceAmountMicros: "4990000", billingPeriod: "P1M", formattedPrice: "$4.990", billingCycleCount: 0, priceCurrencyCode: "CLP", recurrenceMode: 1 },
    ],
  },
  ...overrides,
}) as SubscriptionOffer;

const product = (offers: SubscriptionOffer[]) => ({ id: PLUS_PRODUCT_ID, subscriptionOffers: offers }) as ProductSubscription;

describe("Kizuna Plus subscription offers", () => {
  it("selects the eligible one-month free trial for the chosen base plan", () => {
    const monthlyTrial = makeOffer();
    const annualTrial = makeOffer({ id: "free-month-annual", basePlanIdAndroid: "annual", offerTokenAndroid: "token-annual" });
    expect(offerForPlan(product([monthlyTrial, annualTrial]), "annual")?.offerTokenAndroid).toBe("token-annual");
  });

  it("discloses the one-month trial, localized renewal price, and interval", () => {
    expect(priceCopy(makeOffer(), "monthly")).toContain("1 mes gratis. Después, $4.990 cada mes.");
    expect(priceCopy(makeOffer({ basePlanIdAndroid: "annual" }), "annual")).toContain("$4.990 cada año.");
  });

  it("uses the standard base plan when Play says the user is not trial eligible", () => {
    const regular = makeOffer({
      id: "monthly",
      pricingPhasesAndroid: {
        pricingPhaseList: [
          { priceAmountMicros: "4990000", billingPeriod: "P1M", formattedPrice: "$4.990", billingCycleCount: 0, priceCurrencyCode: "CLP", recurrenceMode: 1 },
        ],
      },
    });
    expect(offerForPlan(product([regular]), "monthly")?.offerTokenAndroid).toBe("token-monthly");
    expect(priceCopy(regular, "monthly")).toContain("$4.990 cada mes.");
  });

  it("compares annual against 12 monthly payments with the real Play prices", () => {
    const monthly = makeOffer({
      pricingPhasesAndroid: {
        pricingPhaseList: [
          { priceAmountMicros: "4990000000", billingPeriod: "P1M", formattedPrice: "$4.990", billingCycleCount: 0, priceCurrencyCode: "CLP", recurrenceMode: 1 },
        ],
      },
    });
    const annual = makeOffer({
      id: "annual",
      basePlanIdAndroid: "annual",
      pricingPhasesAndroid: {
        pricingPhaseList: [
          { priceAmountMicros: "29990000000", billingPeriod: "P1Y", formattedPrice: "$29.990", billingCycleCount: 0, priceCurrencyCode: "CLP", recurrenceMode: 1 },
        ],
      },
    });
    // 4.990 x 12 = 59.880 al año; 29.990 ahorra ~50%
    const cmp = planComparison(monthly, annual);
    expect(cmp?.savingsPct).toBe(50);
    expect(cmp?.annualPerMonth).toContain("2.499");
  });

  it("never invents a discount: no comparison without both regular prices or without savings", () => {
    expect(planComparison(undefined, makeOffer())).toBeNull();
    const expensiveAnnual = makeOffer({
      basePlanIdAndroid: "annual",
      pricingPhasesAndroid: {
        pricingPhaseList: [
          { priceAmountMicros: "59900000", billingPeriod: "P1Y", formattedPrice: "$59.900", billingCycleCount: 0, priceCurrencyCode: "CLP", recurrenceMode: 1 },
        ],
      },
    });
    expect(planComparison(makeOffer(), expensiveAnnual)).toBeNull();
  });

  it("does not claim prices before Play returns localized offer data", () => {
    const plan: PlusPlan = "monthly";
    expect(priceCopy(undefined, plan)).toBe("El precio se mostrará en Google Play antes de confirmar.");
  });
});
