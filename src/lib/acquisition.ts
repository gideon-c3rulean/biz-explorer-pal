import { SUB_PLANS } from './plans';
import { ENABLED_COUNTRIES, getCountry } from './geo';
import { z } from 'zod';
import { offerPriceInCountry, requireProductOffer } from './commerce-catalogue';

export const qualificationSchema = z.object({
  brokerage_name: z.string().trim().min(2).max(200),
  country: z.string().refine(c => ENABLED_COUNTRIES.some(m => m.code === c), 'Choose a supported country'),
  broker_type: z.enum(['independent', 'agency']),
  agent_count: z.number().int().min(1).max(10000),
  active_listings: z.number().int().min(0).max(100000),
  new_listings_monthly: z.number().int().min(0).max(100000),
  markets: z.array(z.string().max(100)).max(30),
  categories: z.array(z.string().max(100)).max(30),
  channels: z.string().max(1000), current_platforms: z.string().max(1000),
  joining_reason: z.string().trim().min(2).max(2000), marketing_consent: z.boolean(),
});
export type Qualification = z.infer<typeof qualificationSchema>;
export const attributionSchema = z.object({
  source: z.string().max(100).default('direct'), utm_source: z.string().max(100).optional(),
  utm_medium: z.string().max(100).optional(), utm_campaign: z.string().max(200).optional(),
  referring_url: z.string().max(500).optional(), landing_page: z.string().max(500).optional(),
});
export type Attribution = z.infer<typeof attributionSchema>;
export const ATTRIBUTION_KEY = 'utopia-acquisition-origin';
export function readAttribution(): Attribution {
  try { const raw = sessionStorage.getItem(ATTRIBUTION_KEY); return attributionSchema.parse(raw ? JSON.parse(raw) : { source: 'direct' }); }
  catch { return { source: 'direct' }; }
}
export function recommendBrokerPlan(active: number, monthly: number) {
  const required = Math.max(active, monthly, 1);
  const plan = SUB_PLANS.find(p => p.standard >= required);
  return plan ? { plan, required, needsReview: false } : { plan: null, required, needsReview: true };
}
export function quoteBrokerPlan(code: string, countryCode: string) {
  const plan = SUB_PLANS.find(p => p.code === code);
  if (!plan || !ENABLED_COUNTRIES.some(c => c.code === countryCode)) throw new Error('Unknown plan or country');
  const country = getCountry(countryCode);
  const price = offerPriceInCountry(requireProductOffer(code), countryCode);
  return { plan, country: country.code, currency: 'AUD', amount: price.exTax, total: price.includingTax, priceBasis: countryCode === 'AU' ? 'catalogue' : 'aud_payable_tax_pending' };
}
export function safeReturnPath(path: string | undefined, fallback = '/dashboard') {
  return path?.startsWith('/') && !path.startsWith('//') && !path.includes('\\') ? path : fallback;
}
export const CONCIERGE_KNOWLEDGE = {
  capabilities: ['Marketplace listings', 'CSV/Excel listing import with saved validation reports and credit-backed draft confirmation', 'Buyer Book CSV/Excel upload and buyer matching', 'AI Deal Desk listing copy, anonymous teaser, information memorandum, financials and outreach', 'PDF, Word, Excel and email deliverables', 'Firm-branded documents and public microsite', 'Enquiries, NDAs and deal documents'],
  limitations: ['No guaranteed enquiries or sales', 'No automatic subscription upgrades', 'No negotiated discounts or annual pricing', 'Financial outputs require broker review, not professional advice', 'A free account, with no active Solo, Growth or Scale plan, includes one Deal Pack for one listing: an indicative valuation summary, teaser and information memorandum. It is not a formal valuation and does not guarantee a buyer. A confirmed email is required before it is used. An active paid plan does not use that credit and buys Deal Packs at the catalogue price. If the plan ends and the credit is still unused, it can be used then', 'Listing publication requires existing platform requirements', 'Prices are payable in AUD. Australian customers pay 10% GST. Customers outside Australia pay the ex-GST amount, with no local-currency price', 'Support tickets are saved in the app; email follow-ups are not enabled'],
  plans: SUB_PLANS,
  markets: ENABLED_COUNTRIES.map(c => ({ code: c.code, name: c.name, currency: c.currency })),
};
