import { describe, expect, test } from "bun:test";
import {
  BROKER_SUBSCRIPTION_OFFERS,
  PRIVATE_SELLER_OFFER,
  offerPriceInCountry,
} from "../src/lib/commerce-catalogue";
import {
  CARD_STATEMENT_DESCRIPTOR_SUFFIX,
  PRODUCT_STATEMENT_DESCRIPTOR,
  cataloguePriceRejection,
  catalogueStripeSetup,
  expectedStripePrice,
  subscriptionPriceIsApproved,
  taxCountryForSubscriptionPrice,
} from "../src/lib/billing/catalogue-prices";

const forbidden = /[<>\\'"*]/;

describe("catalogue Stripe prices", () => {
  test("setup is one product and two AUD prices per offer", () => {
    const setup = catalogueStripeSetup();
    expect(setup.products.map((product) => product.name)).toEqual([
      "Private Business Listing",
      "Solo",
      "Growth",
      "Scale",
      "Deal Pack",
      "Data room",
      "Valuation widget",
    ]);
    const keys = setup.products.flatMap((product) =>
      product.prices.map((price) => price.lookup_key),
    );
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual([
      "utopia_202612_private_listing_180d_aud_gst",
      "utopia_202612_private_listing_180d_aud_ex_gst",
      "utopia_202612_broker_solo_monthly_aud_gst",
      "utopia_202612_broker_solo_monthly_aud_ex_gst",
      "utopia_202612_broker_growth_monthly_aud_gst",
      "utopia_202612_broker_growth_monthly_aud_ex_gst",
      "utopia_202612_broker_scale_monthly_aud_gst",
      "utopia_202612_broker_scale_monthly_aud_ex_gst",
      "utopia_202612_deal_pack_aud_gst",
      "utopia_202612_deal_pack_aud_ex_gst",
      "utopia_202612_data_room_monthly_aud_gst",
      "utopia_202612_data_room_monthly_aud_ex_gst",
      "utopia_202612_valuation_widget_monthly_aud_gst",
      "utopia_202612_valuation_widget_monthly_aud_ex_gst",
    ]);
  });

  test("Australian prices include 10% GST and other countries use the ex-GST amount", () => {
    const amounts = catalogueStripeSetup().products.flatMap((product) =>
      product.prices.map((price) => [
        price.lookup_key,
        price.unit_amount,
        price.tax_behavior,
        price.recurring?.interval ?? null,
      ]),
    );
    expect(amounts).toEqual([
      ["utopia_202612_private_listing_180d_aud_gst", 24900, "inclusive", null],
      ["utopia_202612_private_listing_180d_aud_ex_gst", 22636, "exclusive", null],
      ["utopia_202612_broker_solo_monthly_aud_gst", 10890, "inclusive", "month"],
      ["utopia_202612_broker_solo_monthly_aud_ex_gst", 9900, "exclusive", "month"],
      ["utopia_202612_broker_growth_monthly_aud_gst", 21890, "inclusive", "month"],
      ["utopia_202612_broker_growth_monthly_aud_ex_gst", 19900, "exclusive", "month"],
      ["utopia_202612_broker_scale_monthly_aud_gst", 43890, "inclusive", "month"],
      ["utopia_202612_broker_scale_monthly_aud_ex_gst", 39900, "exclusive", "month"],
      ["utopia_202612_deal_pack_aud_gst", 16390, "inclusive", null],
      ["utopia_202612_deal_pack_aud_ex_gst", 14900, "exclusive", null],
      ["utopia_202612_data_room_monthly_aud_gst", 5390, "inclusive", "month"],
      ["utopia_202612_data_room_monthly_aud_ex_gst", 4900, "exclusive", "month"],
      ["utopia_202612_valuation_widget_monthly_aud_gst", 8690, "inclusive", "month"],
      ["utopia_202612_valuation_widget_monthly_aud_ex_gst", 7900, "exclusive", "month"],
    ]);
    for (const offer of [...BROKER_SUBSCRIPTION_OFFERS, PRIVATE_SELLER_OFFER]) {
      expect(expectedStripePrice(offer, "AU").unit_amount).toBe(
        offerPriceInCountry(offer, "AU").includingTax,
      );
      expect(expectedStripePrice(offer, "GB").unit_amount).toBe(
        offerPriceInCountry(offer, "NZ").includingTax,
      );
      expect(expectedStripePrice(offer, "US").lookup_key).toBe(
        expectedStripePrice(offer, "GB").lookup_key,
      );
    }
  });

  test("a missing or mismatched lookup key is rejected and nothing is invented", () => {
    const expected = expectedStripePrice(BROKER_SUBSCRIPTION_OFFERS[1]!, "AU");
    expect(cataloguePriceRejection(null, expected)).toContain("is not configured");
    expect(cataloguePriceRejection(null, expected)).toContain("No payment has been taken");
    const found = {
      active: true,
      currency: expected.currency,
      unit_amount: expected.unit_amount,
      lookup_key: expected.lookup_key,
      tax_behavior: expected.tax_behavior,
      recurring: expected.recurring,
      metadata: { ...expected.metadata },
    };
    expect(cataloguePriceRejection(found, expected)).toBeNull();
    expect(cataloguePriceRejection({ ...found, unit_amount: 19900 }, expected)).toContain(
      "does not match the catalogue",
    );
    expect(cataloguePriceRejection({ ...found, tax_behavior: "exclusive" }, expected)).toContain(
      "does not match",
    );
    expect(cataloguePriceRejection({ ...found, active: false }, expected)).toContain(
      "is not configured",
    );
  });

  test("subscription renewals accept either approved price and reject a third amount", () => {
    const growth = BROKER_SUBSCRIPTION_OFFERS[1]!;
    const au = expectedStripePrice(growth, "AU");
    const ex = expectedStripePrice(growth, "GB");
    const asPrice = (expected: typeof au) => ({
      active: true,
      currency: expected.currency,
      unit_amount: expected.unit_amount,
      lookup_key: expected.lookup_key,
      tax_behavior: expected.tax_behavior,
      recurring: expected.recurring,
      metadata: { ...expected.metadata },
    });
    expect(subscriptionPriceIsApproved(growth, asPrice(au))).toBe(true);
    expect(subscriptionPriceIsApproved(growth, asPrice(ex))).toBe(true);
    expect(subscriptionPriceIsApproved(growth, { ...asPrice(au), unit_amount: 1 })).toBe(false);
    expect(subscriptionPriceIsApproved(PRIVATE_SELLER_OFFER, asPrice(au))).toBe(false);
  });

  test("plan changes stay on the tax treatment already paid", () => {
    const solo = BROKER_SUBSCRIPTION_OFFERS[0]!;
    expect(
      taxCountryForSubscriptionPrice(
        { unit_amount: 10890, metadata: { tax_treatment: "au_gst_inclusive" } },
        solo,
      ),
    ).toBe("AU");
    expect(
      taxCountryForSubscriptionPrice(
        { unit_amount: 9900, metadata: { tax_treatment: "ex_gst" } },
        solo,
      ),
    ).toBe("GB");
    expect(taxCountryForSubscriptionPrice({ unit_amount: 9900, metadata: {} }, solo)).toBe("GB");
    expect(taxCountryForSubscriptionPrice({ unit_amount: 1, metadata: {} }, solo)).toBe("AU");
  });

  test("statement descriptors fit Stripe limits and do not alter the account descriptor", () => {
    expect(CARD_STATEMENT_DESCRIPTOR_SUFFIX.length).toBeLessThanOrEqual(10);
    expect(PRODUCT_STATEMENT_DESCRIPTOR.length).toBeGreaterThanOrEqual(5);
    expect(PRODUCT_STATEMENT_DESCRIPTOR.length).toBeLessThanOrEqual(22);
    expect(forbidden.test(CARD_STATEMENT_DESCRIPTOR_SUFFIX)).toBe(false);
    expect(forbidden.test(PRODUCT_STATEMENT_DESCRIPTOR)).toBe(false);
    expect(/[A-Za-z]/.test(CARD_STATEMENT_DESCRIPTOR_SUFFIX)).toBe(true);
    expect(PRODUCT_STATEMENT_DESCRIPTOR).toBe("UTOPIA U.BROKER");
    for (const product of catalogueStripeSetup().products) {
      expect(product.statement_descriptor).toBe(PRODUCT_STATEMENT_DESCRIPTOR);
    }
  });
});
