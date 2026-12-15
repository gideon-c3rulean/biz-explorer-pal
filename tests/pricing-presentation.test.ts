import { describe, expect, test } from "bun:test";
import {
  BROKER_ADDON_OFFERS,
  BROKER_SUBSCRIPTION_OFFERS,
  DEAL_PACK_OFFER,
  PRIVATE_SELLER_OFFER,
  offerPriceInCountry,
} from "../src/lib/commerce-catalogue";
import { SUB_PLANS } from "../src/lib/plans";
import {
  ANNUAL_BILLING_AVAILABLE,
  brokerPlanAction,
  brokerPlanComparison,
  offerBenefits,
  perLiveListingExGstCents,
  planCta,
  pricingFaqs,
  pricingOfferCatalog,
  recommendedBrokerOffer,
  validPricingIntent,
} from "../src/lib/pricing-presentation";

describe("pricing presentation", () => {
  test("does not offer annual billing or change catalogue amounts", () => {
    expect(ANNUAL_BILLING_AVAILABLE).toBe(false);
    expect(
      BROKER_SUBSCRIPTION_OFFERS.map((offer) => [
        offer.code,
        offer.priceAudCentsExTax,
        offer.standardAllowance,
        offer.seats,
      ]),
    ).toEqual([
      ["broker_solo_monthly", 9900, 5, 1],
      ["broker_growth_monthly", 19900, 15, 3],
      ["broker_scale_monthly", 39900, 40, 10],
    ]);
    expect(SUB_PLANS.map((plan) => plan.priceCents)).toEqual([9900, 19900, 39900]);
    expect(offerPriceInCountry(PRIVATE_SELLER_OFFER, "AU").includingTax).toBe(24900);
  });

  test("recommends Growth and shows a lower ex-GST cost per live listing than Solo", () => {
    const growth = recommendedBrokerOffer();
    expect(growth.code).toBe("broker_growth_monthly");
    const solo = perLiveListingExGstCents(BROKER_SUBSCRIPTION_OFFERS[0]!);
    const growthUnit = perLiveListingExGstCents(growth);
    const scale = perLiveListingExGstCents(BROKER_SUBSCRIPTION_OFFERS[2]!);
    expect(solo).toBe(1980);
    expect(growthUnit).toBe(1327);
    expect(scale).toBe(998);
    expect(growthUnit!).toBeLessThan(solo!);
    expect(scale!).toBeLessThan(growthUnit!);
  });

  test("comparison cells use the same payable amounts as checkout", () => {
    const comparison = brokerPlanComparison("AU");
    expect(comparison.rows.find((row) => row.label === "Monthly price, ex GST")?.cells).toEqual([
      "A$99",
      "A$199",
      "A$399",
    ]);
    expect(
      comparison.rows.find((row) => row.label === "Monthly price, including GST")?.cells,
    ).toEqual(["A$108.90", "A$218.90", "A$438.90"]);
    expect(comparison.rows.find((row) => row.label === "Annual discount")?.cells).toEqual([
      "Not offered",
      "Not offered",
      "Not offered",
    ]);
    expect(
      brokerPlanComparison("GB").rows.some((row) => row.label === "Monthly price, including GST"),
    ).toBe(false);
  });

  test("benefit lines keep the catalogue allowances and do not invent a trial", () => {
    for (const offer of BROKER_SUBSCRIPTION_OFFERS) {
      const text = offerBenefits(offer).join(" ");
      expect(text).toContain(String(offer.standardAllowance));
      expect(text).toContain(offer.seats === 1 ? "One login" : String(offer.seats));
    }
    expect(offerBenefits(BROKER_SUBSCRIPTION_OFFERS[0]!).join(" ")).not.toContain(
      "Portfolio analytics",
    );
    expect(offerBenefits(recommendedBrokerOffer()).join(" ")).toContain("Portfolio analytics");
    expect(offerBenefits(PRIVATE_SELLER_OFFER).join(" ")).toContain("180 days");
    expect(offerBenefits(PRIVATE_SELLER_OFFER).join(" ")).toContain("No sale commission");
  });

  test("add-on cards use their own inclusions and never the plan or listing templates", () => {
    const forbidden = /0 days|0 businesses|saved-search|One login|Standard placement|Help preparing the advertisement|Keep \d+ businesses/;
    for (const offer of [DEAL_PACK_OFFER, ...BROKER_ADDON_OFFERS]) {
      const lines = offerBenefits(offer);
      expect(lines).toEqual(offer.includes);
      expect(lines.join(" ")).not.toMatch(forbidden);
      expect(lines.length).toBeGreaterThan(0);
    }
    expect(offerBenefits(DEAL_PACK_OFFER)).toEqual([
      "An indicative valuation summary, a teaser and an information memorandum",
      "The first Deal Pack is free on a free account, for one listing",
      "Paid Solo, Growth and Scale plans buy further Deal Packs at this price",
      "Branded PDFs for one of your listings",
    ]);
    expect(DEAL_PACK_OFFER.priceAudCentsExTax).toBe(14900);
    expect(DEAL_PACK_OFFER.excludes.join(" ")).toContain("Not a formal valuation");
    expect(DEAL_PACK_OFFER.excludes.join(" ")).toContain("No guaranteed buyer");
    expect(pricingFaqs("AU").find((item) => item.id === "free")?.answer).toContain("not a formal valuation");
    expect(pricingFaqs("AU").find((item) => item.id === "free")?.answer).toContain("does not guarantee a buyer");
    expect(offerBenefits(BROKER_ADDON_OFFERS[0]!)).toContain("Upload files to a listing's data room");
    expect(offerBenefits(BROKER_ADDON_OFFERS[1]!).join(" ")).toContain("broker tools page");
    expect(() =>
      offerBenefits({ ...DEAL_PACK_OFFER, code: "unlisted_addon", includes: [] }),
    ).toThrow("No inclusions are defined");
  });

  test("calls to action name the plan and do not charge the current plan again", () => {
    const growth = recommendedBrokerOffer();
    expect(planCta(growth, "new")).toBe("Start Growth");
    expect(planCta(growth, "change")).toBe("Change to Growth");
    expect(planCta(growth, "current")).toBe("Current plan");
    expect(planCta(PRIVATE_SELLER_OFFER, "new")).toBe("Advertise for 180 days");
    const live = {
      subscriptionId: "sub_123",
      periodEnd: "2099-01-01T00:00:00.000Z",
      planCode: "broker_growth_monthly",
    };
    expect(brokerPlanAction(growth, live)).toBe("current");
    expect(brokerPlanAction(BROKER_SUBSCRIPTION_OFFERS[0]!, live)).toBe("change");
    expect(brokerPlanAction(PRIVATE_SELLER_OFFER, live)).toBe("new");
    expect(brokerPlanAction(growth, { ...live, periodEnd: "2000-01-01T00:00:00.000Z" })).toBe(
      "new",
    );
  });

  test("structured data and FAQs use Australian catalogue totals", () => {
    const catalog = pricingOfferCatalog();
    expect(
      catalog.itemListElement.map((item) => [item.name, item.price, item.priceCurrency]),
    ).toEqual([
      ["Solo", "108.90", "AUD"],
      ["Growth", "218.90", "AUD"],
      ["Scale", "438.90", "AUD"],
      ["Private Business Listing", "249.00", "AUD"],
    ]);
    const faqs = pricingFaqs("AU");
    expect(faqs.map((item) => item.id)).toEqual([
      "free",
      "slot",
      "cancel",
      "refund",
      "data",
      "trial-annual",
      "commission",
      "seats",
      "international",
      "support",
    ]);
    const joined = faqs.map((item) => item.answer).join(" ");
    expect(joined).toContain("does not offer a blanket money-back guarantee");
    expect(joined).toContain("annual billing is not offered");
    expect(joined).toContain("Stripe");
    expect(joined).toContain("A$218.90");
    expect(validPricingIntent("broker_growth_monthly")).toBe("broker_growth_monthly");
    expect(validPricingIntent("custom-negotiated")).toBeNull();
  });
});
