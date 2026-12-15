import { DEAL_PACK_COPY } from './deal-pack-entitlement';
import { PRIVATE_LISTING_DAYS, PRIVATE_LISTING_TOTAL_CENTS, SINGLE_LISTING_CENTS, SUB_PLANS } from './plans';

export type ProductOffer = {
  code: string; name: string; customer: 'private_seller' | 'broker'; kind: 'single' | 'sub';
  priceAudCentsExTax: number; billingFrequency: 'one_off' | 'monthly'; standardAllowance: number;
  boostedAllowance: number; publicationDays: number; seats: number; renewsMonthly: boolean;
  cancellation: string; rollover: string; includes: string[]; excludes: string[]; popular?: boolean;
  /** Monthly add-on. Does not replace the broker's Solo, Growth or Scale subscription. */
  addon?: boolean;
  /** One-off purchase tied to one listing. */
  perListing?: boolean;
};
const NO_OUTCOME = 'No guaranteed buyer, sale or transaction outcome';
export const PRIVATE_SELLER_OFFER: ProductOffer = {
  code: 'private_listing_180d', name: 'Private Business Listing', customer: 'private_seller', kind: 'single',
  priceAudCentsExTax: SINGLE_LISTING_CENTS, billingFrequency: 'one_off', standardAllowance: 1,
  boostedAllowance: 0, publicationDays: PRIVATE_LISTING_DAYS, seats: 1, renewsMonthly: false,
  cancellation: 'One-time payment. No recurring charge. Renewal requires your explicit action.',
  rollover: 'One approved business advertisement for 180 days from publication.',
  includes: ['One business listing', 'AI-assisted listing preparation', 'Listing editing and dashboard', 'Buyer enquiry inbox', 'Performance analytics', 'Saved-search buyer notifications', 'Standard marketplace placement', 'No sale commission'],
  excludes: ['Self-service advertising; not a full-service brokerage engagement', NO_OUTCOME],
};
export const BROKER_SUBSCRIPTION_OFFERS: ProductOffer[] = SUB_PLANS.map(plan => ({
  code: plan.code, name: plan.name, customer: 'broker', kind: 'sub', priceAudCentsExTax: plan.priceCents,
  billingFrequency: 'monthly', standardAllowance: plan.standard, boostedAllowance: 0,
  publicationDays: 0, seats: plan.seats ?? 1, renewsMonthly: true, popular: Boolean(plan.highlight),
  cancellation: 'Renews monthly. Cancel at any time; access continues until the paid billing period ends.',
  rollover: 'Active listing slots, not monthly credits. Drafts and inactive listings use no slots. No credit rollover applies.',
  includes: [`${plan.standard} active listing slots`, `${plan.seats ?? 1} user${plan.seats === 1 ? '' : 's'}`, 'Broker profile', 'Listing management', 'Buyer enquiries', 'Broker dashboard', ...(plan.standard > 5 ? ['Portfolio analytics and reporting'] : [])],
  excludes: [NO_OUTCOME],
}));
export const DEAL_PACK_OFFER: ProductOffer = {
  code: 'deal_pack', name: 'Deal Pack', customer: 'broker', kind: 'single', perListing: true,
  priceAudCentsExTax: 14900, billingFrequency: 'one_off', standardAllowance: 1, boostedAllowance: 0,
  publicationDays: 0, seats: 1, renewsMonthly: false,
  cancellation: 'The first Deal Pack is free on a free account. Further packs are a one-time payment for one listing, with no recurring charge.',
  rollover: 'One listing. The drafts stay on that listing for you to review and download.',
  includes: [
    'An indicative valuation summary, a teaser and an information memorandum',
    DEAL_PACK_COPY.pricingFreeLine,
    DEAL_PACK_COPY.pricingPaidLine,
    'Branded PDFs for one of your listings',
  ],
  excludes: ['Not a formal valuation or financial advice', NO_OUTCOME],
};
export const DATA_ROOM_OFFER: ProductOffer = {
  code: 'data_room_monthly', name: 'Data room', customer: 'broker', kind: 'sub', addon: true,
  priceAudCentsExTax: 4900, billingFrequency: 'monthly', standardAllowance: 0, boostedAllowance: 0,
  publicationDays: 0, seats: 1, renewsMonthly: true,
  cancellation: 'Renews monthly. Ends if you cancel it, or when your broker plan is no longer active.',
  rollover: 'Documents stay in your account. Buyers cannot open them once the add-on has ended.',
  includes: [
    "Upload files to a listing's data room",
    'Buyers accept a confidentiality undertaking before a file opens',
    'Every opening is logged for you',
    'Requires an active Solo, Growth or Scale plan, and ends when that plan ends',
  ],
  excludes: [NO_OUTCOME],
};
export const VALUATION_WIDGET_OFFER: ProductOffer = {
  code: 'valuation_widget_monthly', name: 'Valuation widget', customer: 'broker', kind: 'sub', addon: true,
  priceAudCentsExTax: 7900, billingFrequency: 'monthly', standardAllowance: 0, boostedAllowance: 0,
  publicationDays: 0, seats: 1, renewsMonthly: true,
  cancellation: 'Renews monthly. Ends if you cancel it, or when your broker plan is no longer active.',
  rollover: 'Saved seller leads remain in your account. The embed stops accepting new enquiries when the add-on ends.',
  includes: [
    'An embed for your own website',
    'An indicative earnings-multiple range, labelled as not a formal valuation',
    "The visitor's name and email are saved as a seller lead on your broker tools page",
    'Requires an active Solo, Growth or Scale plan, and ends when that plan ends',
  ],
  excludes: [NO_OUTCOME],
};
export const BROKER_ADDON_OFFERS = [DATA_ROOM_OFFER, VALUATION_WIDGET_OFFER];
export const PRODUCT_OFFERS = [PRIVATE_SELLER_OFFER, ...BROKER_SUBSCRIPTION_OFFERS, DEAL_PACK_OFFER, ...BROKER_ADDON_OFFERS];
export function getProductOffer(code: string) { return PRODUCT_OFFERS.find(offer => offer.code === code) ?? null; }
export function requireProductOffer(code: string): ProductOffer {
  const offer = getProductOffer(code);
  if (!offer) throw new Error('Unknown product. This product is not available for new purchases.');
  return offer;
}
/** No approved local price list exists. All new purchases are payable in AUD. */
export function offerPriceInCountry(offer: ProductOffer, countryCode: string) {
  const tax = countryCode === 'AU' ? { rate: 0.1, label: 'GST' } : { rate: 0, label: 'Australian GST' };
  const includingTax = countryCode === 'AU' && offer.code === 'private_listing_180d'
    ? PRIVATE_LISTING_TOTAL_CENTS : Math.round(offer.priceAudCentsExTax * (1 + tax.rate));
  return { exTax: offer.priceAudCentsExTax, includingTax, tax, currency: 'AUD' as const };
}
export function formatPayable(amount: number) {
  return `A$${(amount / 100).toLocaleString('en-AU', { minimumFractionDigits: amount % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
}
