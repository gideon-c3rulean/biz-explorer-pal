// Public AUD catalogue. Historical products are read-only compatibility entries.
export type AdPack = {
  code: string;
  name: string;
  type: "casual" | "boosted";
  standard: number;
  boosted: number;
  priceCents: number; // ex GST
};

export type SubPlan = {
  code: string;
  name: string;
  standard: number;
  boosted: number;
  priceCents: number; // monthly, ex GST
  seats?: number;
  highlight?: boolean;
};

export const LEGACY_AD_PACKS: AdPack[] = [
  { code: "casual-6", name: "Casual 6 Pack", type: "casual", standard: 6, boosted: 0, priceCents: 12000 },
  { code: "casual-12", name: "Casual 12 Pack", type: "casual", standard: 12, boosted: 0, priceCents: 24000 },
  { code: "casual-25", name: "Casual 25 Pack", type: "casual", standard: 25, boosted: 0, priceCents: 50000 },
  { code: "casual-50", name: "Casual 50 Pack", type: "casual", standard: 50, boosted: 0, priceCents: 100000 },
  { code: "boost-6", name: "Boosted 6 Pack", type: "boosted", standard: 6, boosted: 6, priceCents: 18000 },
  { code: "boost-12", name: "Boosted 12 Pack", type: "boosted", standard: 12, boosted: 12, priceCents: 36000 },
  { code: "boost-25", name: "Boosted 25 Pack", type: "boosted", standard: 25, boosted: 25, priceCents: 75000 },
  { code: "boost-50", name: "Boosted 50 Pack", type: "boosted", standard: 50, boosted: 50, priceCents: 150000 },
];

export const LEGACY_SUB_PLANS: SubPlan[] = [
  { code: "sub-base", name: "Base", standard: 10, boosted: 0, priceCents: 20000 },
  { code: "sub-standard", name: "Standard", standard: 25, boosted: 0, priceCents: 50000, highlight: true },
  { code: "sub-pro", name: "Pro", standard: 50, boosted: 10, priceCents: 110000 },
  { code: "sub-boosted", name: "Boosted", standard: 100, boosted: 50, priceCents: 250000 },
];

export const AD_PACKS: AdPack[] = []; // Retired from new sales, not from purchase history.
export const SUB_PLANS: SubPlan[] = [
  { code: "broker_solo_monthly", name: "Solo", standard: 5, boosted: 0, seats: 1, priceCents: 9900 },
  { code: "broker_growth_monthly", name: "Growth", standard: 15, boosted: 0, seats: 3, priceCents: 19900, highlight: true },
  { code: "broker_scale_monthly", name: "Scale", standard: 40, boosted: 0, seats: 10, priceCents: 39900 },
];
export const PRIVATE_LISTING_TOTAL_CENTS = 24900;
export const SINGLE_LISTING_CENTS = 22636; // Rounded ex-GST component of A$249 inclusive.
export const PRIVATE_LISTING_DAYS = 180;


export const GST_RATE = 0.1;

export function withGstCents(centsExGst: number) {
  return Math.round(centsExGst * (1 + GST_RATE));
}

/**
 * Locale-aware money formatter. `amount` is in the currency's minor units
 * (e.g. AUD cents); `divisor` converts to major units (100 for AUD, 1 for IDR).
 * Pass a locale's currency/currencyLocale/currencyDivisor from src/lib/i18n.
 */
export function formatMoney(
  amount: number,
  opts: { currency?: string; currencyLocale?: string; divisor?: number } = {},
) {
  const { currency = "AUD", currencyLocale = "en-AU", divisor = 100 } = opts;
  return new Intl.NumberFormat(currencyLocale, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount / divisor).replace(/[\u00a0\u202f]/g, " ");
}

/** AUD convenience wrapper — the default market. */
export function formatAud(cents: number) {
  return formatMoney(cents, { currency: "AUD", currencyLocale: "en-AU", divisor: 100 });
}

export function findPlan(code: string): { kind: "pack" | "sub" | "single"; plan: AdPack | SubPlan | null } {
  if (code === "single-listing" || code === "private_listing_180d") return { kind: "single", plan: null };
  const pack = LEGACY_AD_PACKS.find((p) => p.code === code);
  if (pack) return { kind: "pack", plan: pack };
  const sub = [...SUB_PLANS, ...LEGACY_SUB_PLANS].find((p) => p.code === code);
  if (sub) return { kind: "sub", plan: sub };
  return { kind: "pack", plan: null };
}

export const INDUSTRIES = [
  "Food & Drink",
  "Health, Beauty & Fitness",
  "Retail",
  "Commercial Services",
  "Personal Services",
  "Cleaning & Maintenance",
  "Accommodation, Tourism & Leisure",
  "Miscellaneous",
];

export const STATES = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"];
