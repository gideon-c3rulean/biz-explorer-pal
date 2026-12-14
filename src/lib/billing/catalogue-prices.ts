import { PRODUCT_OFFERS, offerPriceInCountry, type ProductOffer } from "../commerce-catalogue";

/** Card-charge suffix. Stripe joins it to the account prefix as `{prefix}* {suffix}`. */
export const CARD_STATEMENT_DESCRIPTOR_SUFFIX = "U.BROKER";

/**
 * Static descriptor on Utopia.Broker products, used for subscription invoices.
 * The account statement descriptor is not changed. `*` is not allowed here.
 */
export const PRODUCT_STATEMENT_DESCRIPTOR = "UTOPIA U.BROKER";

export const CATALOGUE_VERSION = "2026-12";

export type TaxTreatment = "au_gst_inclusive" | "ex_gst";

export type CatalogueStripePrice = {
  lookup_key: string;
  currency: "aud";
  unit_amount: number;
  tax_behavior: "inclusive" | "exclusive";
  recurring: { interval: "month" } | null;
  metadata: {
    product_code: string;
    catalogue_version: typeof CATALOGUE_VERSION;
    tax_treatment: TaxTreatment;
  };
};

export type CatalogueStripeProduct = {
  name: string;
  statement_descriptor: typeof PRODUCT_STATEMENT_DESCRIPTOR;
  metadata: { product_code: string; catalogue_version: typeof CATALOGUE_VERSION };
  prices: CatalogueStripePrice[];
};

export type ResolvedCataloguePrice = {
  active?: boolean | null;
  currency: string | null;
  unit_amount: number | null;
  lookup_key?: string | null;
  tax_behavior?: string | null;
  recurring?: { interval: string | null } | null;
  metadata?: Record<string, string> | null;
};

/** Australian checkout uses the GST-inclusive price. Every other country uses the ex-GST price. */
export function expectedStripePrice(
  offer: ProductOffer,
  countryCode: string,
): CatalogueStripePrice {
  const australia = countryCode === "AU";
  const charge = offerPriceInCountry(offer, australia ? "AU" : "GB");
  const tax_treatment: TaxTreatment = australia ? "au_gst_inclusive" : "ex_gst";
  return {
    lookup_key: `utopia_202612_${offer.code}_${australia ? "aud_gst" : "aud_ex_gst"}`,
    currency: "aud",
    unit_amount: charge.includingTax,
    tax_behavior: australia ? "inclusive" : "exclusive",
    recurring: offer.kind === "sub" ? { interval: "month" } : null,
    metadata: { product_code: offer.code, catalogue_version: CATALOGUE_VERSION, tax_treatment },
  };
}

export function catalogueStripeSetup(): { products: CatalogueStripeProduct[] } {
  return {
    products: PRODUCT_OFFERS.map((offer) => ({
      name: offer.name,
      statement_descriptor: PRODUCT_STATEMENT_DESCRIPTOR,
      metadata: { product_code: offer.code, catalogue_version: CATALOGUE_VERSION },
      prices: [expectedStripePrice(offer, "AU"), expectedStripePrice(offer, "GB")],
    })),
  };
}

/** Null when the provider price is the catalogue price. Otherwise a fail-closed message. */
export function cataloguePriceRejection(
  found: ResolvedCataloguePrice | null,
  expected: CatalogueStripePrice,
): string | null {
  if (!found || found.active === false) {
    return `Catalogue price ${expected.lookup_key} is not configured. No payment has been taken.`;
  }
  const recurringOk = expected.recurring
    ? found.recurring?.interval === expected.recurring.interval
    : !found.recurring;
  const meta = found.metadata ?? {};
  const matches =
    found.currency === expected.currency &&
    found.unit_amount === expected.unit_amount &&
    found.tax_behavior === expected.tax_behavior &&
    found.lookup_key === expected.lookup_key &&
    meta.product_code === expected.metadata.product_code &&
    meta.catalogue_version === expected.metadata.catalogue_version &&
    meta.tax_treatment === expected.metadata.tax_treatment &&
    recurringOk;
  if (!matches) {
    return `Provider price ${expected.lookup_key} does not match the catalogue. No payment has been taken.`;
  }
  return null;
}

export function subscriptionPriceIsApproved(
  offer: ProductOffer,
  price: ResolvedCataloguePrice,
): boolean {
  if (price.currency !== "aud" || price.recurring?.interval !== "month") return false;
  return (["AU", "GB"] as const).some((country) => {
    const expected = expectedStripePrice(offer, country);
    return cataloguePriceRejection({ ...price, active: price.active ?? true }, expected) === null;
  });
}

/** Keep an existing subscription on the tax treatment of the price it already uses. */
export function taxCountryForSubscriptionPrice(
  price: { unit_amount: number | null; metadata?: Record<string, string> | null },
  offer: ProductOffer | null,
): "AU" | "GB" {
  const treatment = price.metadata?.tax_treatment;
  if (treatment === "ex_gst") return "GB";
  if (treatment === "au_gst_inclusive") return "AU";
  if (offer && price.unit_amount === offerPriceInCountry(offer, "GB").includingTax) {
    const au = offerPriceInCountry(offer, "AU").includingTax;
    if (price.unit_amount !== au) return "GB";
  }
  return "AU";
}

export function oneTimeStatementDescriptor(): { statement_descriptor_suffix: string } {
  return { statement_descriptor_suffix: CARD_STATEMENT_DESCRIPTOR_SUFFIX };
}
