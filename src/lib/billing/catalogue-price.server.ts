import type Stripe from "stripe";
import type { ProductOffer } from "../commerce-catalogue";
import {
  PRODUCT_STATEMENT_DESCRIPTOR,
  cataloguePriceRejection,
  expectedStripePrice,
} from "./catalogue-prices";

/**
 * Resolves the live Stripe price for a catalogue offer and country.
 * Missing or mismatched lookup keys fail closed. This does not create prices.
 */
export async function cataloguePrice(stripe: Stripe, offer: ProductOffer, countryCode: string) {
  const expected = expectedStripePrice(offer, countryCode);
  const existing = await stripe.prices.list({
    lookup_keys: [expected.lookup_key],
    limit: 1,
    active: true,
  });
  const found = existing.data[0] ?? null;
  const rejection = cataloguePriceRejection(found, expected);
  if (rejection || !found) {
    throw new Error(
      rejection ??
        `Catalogue price ${expected.lookup_key} is not configured. No payment has been taken.`,
    );
  }
  const productId = typeof found.product === "string" ? found.product : found.product.id;
  const product = await stripe.products.retrieve(productId);
  if (product.metadata?.product_code !== offer.code) {
    throw new Error(
      `Provider product for ${expected.lookup_key} does not match the catalogue. No payment has been taken.`,
    );
  }
  if (product.statement_descriptor !== PRODUCT_STATEMENT_DESCRIPTOR) {
    await stripe.products.update(productId, { statement_descriptor: PRODUCT_STATEMENT_DESCRIPTOR });
  }
  return found.id;
}
