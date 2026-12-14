import { z } from 'zod';
import { findPlan } from '../plans';
import { COUNTRIES, ENABLED_COUNTRIES, priceInCountry, taxFor } from '../geo';
import { getProductOffer, offerPriceInCountry } from '../commerce-catalogue';
export const checkoutMetadataSchema = z.object({
  user_id: z.string().uuid(), plan_code: z.string().min(1), plan_kind: z.enum(['single','pack','sub']),
  standard: z.coerce.number().int().nonnegative(), boosted: z.coerce.number().int().nonnegative(),
  currency: z.string().length(3), amount_cents: z.coerce.number().int().nonnegative(),
  country_code: z.string().length(2).optional(), catalogue_version: z.string().optional(),
  explee_session_id: z.string().uuid().optional(), customer_type: z.enum(['broker','private_seller']).optional(),
  listing_id: z.string().uuid().optional(),
});
export function verifiedCheckout(session: { metadata: unknown; payment_status: string; currency: string | null; amount_total: number | null }) {
  if (session.payment_status !== 'paid') throw new Error('Payment is not paid.');
  const m = checkoutMetadataSchema.parse(session.metadata);
  const offer = getProductOffer(m.plan_code);
  const { kind, plan } = findPlan(m.plan_code);
  if (!offer && !plan && m.plan_code !== 'single-listing') throw new Error('Unknown plan.');
  const standard = offer?.standardAllowance ?? plan?.standard ?? 1;
  const boosted = offer?.boostedAllowance ?? plan?.boosted ?? 0;
  if (m.plan_kind !== (offer?.kind ?? kind) || m.standard !== standard || m.boosted !== boosted) throw new Error('Plan allowances do not match the catalogue.');
  if (session.currency?.toUpperCase() !== m.currency.toUpperCase() || session.amount_total !== m.amount_cents) throw new Error('Payment amount or currency does not match.');
  let expected: number;
  if (offer) {
    if (m.catalogue_version !== '2026-12' || m.currency !== 'AUD' || !m.country_code || !ENABLED_COUNTRIES.some((country) => country.code === m.country_code)) throw new Error('Unapproved payment market or catalogue.');
    if (offer.perListing && !m.listing_id) throw new Error('A listing is required for this purchase.');
    expected = offerPriceInCountry(offer, m.country_code).includingTax;
  } else {
    const country = COUNTRIES.find(c => c.currency === m.currency.toUpperCase());
    if (!country) throw new Error('Unknown payment currency.');
    expected = Math.round(priceInCountry(plan?.priceCents ?? 20000, country.code) * (1 + taxFor(country.code).rate));
  }
  if (m.amount_cents !== expected) throw new Error('Amount does not match the current catalogue quote.');
  return { ...m, standard, boosted, currency: m.currency.toUpperCase() };
}
export function subscriptionCapacity(code: string) {
  const offer = getProductOffer(code);
  if (!offer || offer.kind !== 'sub') throw new Error('Unknown subscription.');
  return { slots: offer.standardAllowance, seats: offer.seats };
}
