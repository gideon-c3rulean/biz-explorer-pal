import { AD_PACKS, SINGLE_LISTING_CENTS, SUB_PLANS, findPlan } from './plans';
import { priceInCountry, taxFor } from './geo';

export type ProductCustomer = 'private_seller' | 'broker' | 'any_seller';
export type BillingFrequency = 'one_off' | 'monthly';

export type ProductOffer = {
  code: string;
  name: string;
  customer: ProductCustomer;
  kind: 'single' | 'pack' | 'sub';
  priceAudCentsExTax: number;
  billingFrequency: BillingFrequency;
  standardAllowance: number;
  boostedAllowance: number;
  publicationDays: number;
  creditExpiryMonths: number;
  renewsMonthly: boolean;
  cancellation: string;
  rollover: string;
  includes: string[];
  excludes: string[];
};

const SETUP = 'Complimentary account setup and listing migration';
const ADVERTISING_ONLY = 'Marketplace advertising only; not a full-service brokerage engagement';
const NO_OUTCOME = 'No guaranteed buyer, sale, negotiation service or transaction outcome';

export const PRIVATE_SELLER_OFFER: ProductOffer = {
  code: 'single-listing',
  name: 'Single listing',
  customer: 'private_seller',
  kind: 'single',
  priceAudCentsExTax: SINGLE_LISTING_CENTS,
  billingFrequency: 'one_off',
  standardAllowance: 1,
  boostedAllowance: 0,
  publicationDays: 90,
  creditExpiryMonths: 12,
  renewsMonthly: false,
  cancellation: 'One-off purchase; no subscription renewal.',
  rollover: 'One standard listing credit. Once redeemed, the listing runs for 90 days.',
  includes: ['One business advertisement for 90 days', 'Buyer enquiry inbox', 'Listing editing', SETUP],
  excludes: [ADVERTISING_ONLY, NO_OUTCOME, 'Boosted promotion is not included'],
};

function subscriptionOffer(plan: (typeof SUB_PLANS)[number]): ProductOffer {
  return {
    code: plan.code,
    name: plan.name,
    customer: 'broker',
    kind: 'sub',
    priceAudCentsExTax: plan.priceCents,
    billingFrequency: 'monthly',
    standardAllowance: plan.standard,
    boostedAllowance: plan.boosted,
    publicationDays: 90,
    creditExpiryMonths: 12,
    renewsMonthly: true,
    cancellation: 'Cancel anytime; the subscription continues until the end of the paid month.',
    rollover: 'Credits expire 12 months from purchase. Unredeemed subscription credits do not roll over after cancellation.',
    includes: [
      `${plan.standard} standard listing credits per monthly allowance`,
      plan.boosted > 0 ? `${plan.boosted} boosted listing credits per monthly allowance` : 'No boosted listing credits included',
      'Each redeemed standard listing runs for 90 days',
      SETUP,
    ],
    excludes: [NO_OUTCOME],
  };
}

function packOffer(pack: (typeof AD_PACKS)[number]): ProductOffer {
  return {
    code: pack.code,
    name: pack.name,
    customer: 'any_seller',
    kind: 'pack',
    priceAudCentsExTax: pack.priceCents,
    billingFrequency: 'one_off',
    standardAllowance: pack.standard,
    boostedAllowance: pack.boosted,
    publicationDays: 90,
    creditExpiryMonths: 12,
    renewsMonthly: false,
    cancellation: 'One-off purchase; no subscription renewal.',
    rollover: 'Unused pack credits expire 12 months from purchase.',
    includes: [
      `${pack.standard} standard listing credits`,
      pack.boosted > 0 ? `${pack.boosted} boosted listing credits` : 'No boosted listing credits included',
      'Each redeemed standard listing runs for 90 days',
      SETUP,
    ],
    excludes: [NO_OUTCOME],
  };
}

export const BROKER_SUBSCRIPTION_OFFERS = SUB_PLANS.map(subscriptionOffer);
export const CASUAL_PACK_OFFERS = AD_PACKS.map(packOffer);
export const PRODUCT_OFFERS = [PRIVATE_SELLER_OFFER, ...BROKER_SUBSCRIPTION_OFFERS, ...CASUAL_PACK_OFFERS];

export function getProductOffer(code: string): ProductOffer | null {
  return PRODUCT_OFFERS.find((offer) => offer.code === code) ?? null;
}

export function requireProductOffer(code: string): ProductOffer {
  const offer = getProductOffer(code);
  if (!offer) throw new Error('Unknown product.');
  const catalogueEntry = findPlan(code);
  if (catalogueEntry.kind !== offer.kind) throw new Error('Product configuration mismatch.');
  return offer;
}

export function offerPriceInCountry(offer: ProductOffer, countryCode: string) {
  const exTax = priceInCountry(offer.priceAudCentsExTax, countryCode);
  const tax = taxFor(countryCode);
  return {
    exTax,
    includingTax: Math.round(exTax * (1 + tax.rate)),
    tax,
  };
}
