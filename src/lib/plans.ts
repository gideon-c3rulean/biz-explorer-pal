// Utopia.Broker pricing (AUD, ex-GST in cents). GST 10% added at checkout.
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
  highlight?: boolean;
};

export const AD_PACKS: AdPack[] = [
  { code: "casual-6", name: "Casual 6 Pack", type: "casual", standard: 6, boosted: 0, priceCents: 120000 },
  { code: "casual-12", name: "Casual 12 Pack", type: "casual", standard: 12, boosted: 0, priceCents: 195000 },
  { code: "casual-25", name: "Casual 25 Pack", type: "casual", standard: 25, boosted: 0, priceCents: 215000 },
  { code: "casual-50", name: "Casual 50 Pack", type: "casual", standard: 50, boosted: 0, priceCents: 325000 },
  { code: "boost-6", name: "Boosted 6 Pack", type: "boosted", standard: 6, boosted: 6, priceCents: 150000 },
  { code: "boost-12", name: "Boosted 12 Pack", type: "boosted", standard: 12, boosted: 12, priceCents: 255000 },
  { code: "boost-25", name: "Boosted 25 Pack", type: "boosted", standard: 25, boosted: 25, priceCents: 325000 },
  { code: "boost-50", name: "Boosted 50 Pack", type: "boosted", standard: 50, boosted: 50, priceCents: 575000 },
];

export const SUB_PLANS: SubPlan[] = [
  { code: "sub-base", name: "Base", standard: 10, boosted: 0, priceCents: 46000 },
  { code: "sub-standard", name: "Standard", standard: 25, boosted: 0, priceCents: 92000, highlight: true },
  { code: "sub-pro", name: "Pro", standard: 50, boosted: 10, priceCents: 168000 },
  { code: "sub-boosted", name: "Boosted", standard: 100, boosted: 50, priceCents: 252000 },
];

export const SINGLE_LISTING_CENTS = 22000; // pay-per-listing for private sellers, ex GST

export const GST_RATE = 0.1;

export function withGstCents(centsExGst: number) {
  return Math.round(centsExGst * (1 + GST_RATE));
}

export function formatAud(cents: number) {
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 }).format(cents / 100);
}

export function findPlan(code: string): { kind: "pack" | "sub" | "single"; plan: AdPack | SubPlan | null } {
  if (code === "single-listing") return { kind: "single", plan: null };
  const pack = AD_PACKS.find((p) => p.code === code);
  if (pack) return { kind: "pack", plan: pack };
  const sub = SUB_PLANS.find((p) => p.code === code);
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
