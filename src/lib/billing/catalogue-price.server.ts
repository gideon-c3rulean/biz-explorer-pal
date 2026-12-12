import type Stripe from 'stripe';
import { offerPriceInCountry, type ProductOffer } from '../commerce-catalogue';
/** Stable provider mappings for new products only; never edit historical Stripe prices. */
export async function cataloguePrice(stripe: Stripe, offer: ProductOffer) {
  const lookupKey = `utopia_202612_${offer.code}_aud_gst`;
  const existing = await stripe.prices.list({ lookup_keys: [lookupKey], limit: 1, active: true });
  const found = existing.data[0];
  const amount = offerPriceInCountry(offer, 'AU').includingTax;
  if (found) {
    if (found.unit_amount !== amount || found.currency !== 'aud' || (offer.kind === 'sub' && found.recurring?.interval !== 'month')) throw new Error('Provider price does not match the catalogue.');
    return found.id;
  }
  const product = await stripe.products.create({ name: offer.name, metadata: { product_code: offer.code } }, { idempotencyKey: `product:${lookupKey}` });
  const price = await stripe.prices.create({ product: product.id, currency: 'aud', unit_amount: amount, lookup_key: lookupKey, metadata: { product_code: offer.code }, ...(offer.kind === 'sub' ? { recurring: { interval: 'month' } } : {}) }, { idempotencyKey: `price:${lookupKey}` });
  return price.id;
}
