import { describe, expect, test } from "bun:test";
import { getProductOffer } from "../src/lib/commerce-catalogue";
import { indicativeValuation } from "../src/lib/indicative-valuation";
import { catalogueStripeSetup } from "../src/lib/billing/catalogue-prices";

describe("broker product boundaries", () => {
  test("network pricing is not a self-serve catalogue product", () => {
    expect(getProductOffer("broker_network_scale_monthly")).toBeNull();
    expect(catalogueStripeSetup().products.some((product) => product.name === "Network")).toBe(false);
  });

  test("deal pack and add-on charges match the published ex-GST prices", () => {
    const setup = catalogueStripeSetup();
    const price = (code: string, gst: boolean) => setup.products.find((product) => product.metadata.product_code === code)?.prices.find((item) => item.metadata.tax_treatment === (gst ? "au_gst_inclusive" : "ex_gst"));
    expect(price("deal_pack", false)?.unit_amount).toBe(14900);
    expect(price("deal_pack", true)?.unit_amount).toBe(16390);
    expect(price("data_room_monthly", false)?.unit_amount).toBe(4900);
    expect(price("data_room_monthly", true)?.unit_amount).toBe(5390);
    expect(price("valuation_widget_monthly", false)?.unit_amount).toBe(7900);
    expect(price("valuation_widget_monthly", true)?.unit_amount).toBe(8690);
    expect(getProductOffer("deal_pack")?.perListing).toBe(true);
    expect(getProductOffer("data_room_monthly")?.addon).toBe(true);
  });

  test("indicative valuation stays inside the published multiple method", () => {
    const stable = indicativeValuation({ industry: "Retail", profit: 100000, years: 3, independence: 0, growth: "stable" });
    expect(stable?.low).toBe(160000);
    expect(stable?.high).toBe(260000);
    expect(indicativeValuation({ industry: "Not real", profit: 100000, years: 3, independence: 0, growth: "stable" })).toBeNull();
    expect(indicativeValuation({ industry: "Retail", profit: 0, years: 3, independence: 0, growth: "stable" })).toBeNull();
  });
});
