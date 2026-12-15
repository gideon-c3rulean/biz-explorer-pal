import { INDUSTRIES } from "./plans";

/** Illustrative earnings multiples. Not a formal valuation or a local appraisal. */
export const INDICATIVE_MULTIPLES: Record<string, [number, number]> = {
  "Food & Drink": [1.5, 2.5],
  "Health, Beauty & Fitness": [1.8, 2.8],
  Retail: [1.6, 2.6],
  "Commercial Services": [2.2, 3.2],
  "Personal Services": [1.7, 2.7],
  "Cleaning & Maintenance": [1.8, 2.8],
  "Accommodation, Tourism & Leisure": [2.0, 3.0],
  Miscellaneous: [1.7, 2.7],
};

export const INDICATIVE_VALUATION_NOTICE =
  "This range is indicative. It is not a formal valuation, an appraisal, or financial, legal or accounting advice. No buyer, sale or price is guaranteed.";

export type ValuationGrowth = "declining" | "stable" | "growing";
export type CustomerConcentration = "low" | "balanced" | "high";
export type RecurringRevenue = "none" | "some" | "most";

export function indicativeValuation(input: {
  industry: string;
  profit: number;
  years: number;
  independence: number;
  growth: ValuationGrowth;
  /** Omitted factors are neutral, so existing widget results stay on the published method. */
  customerConcentration?: CustomerConcentration;
  recurringRevenue?: RecurringRevenue;
}) {
  if (!INDUSTRIES.includes(input.industry)) return null;
  // Cap is high enough for zero-decimal currencies such as IDR and VND, and still inside safe integers.
  if (!Number.isFinite(input.profit) || input.profit <= 0 || input.profit > 1e15) return null;
  const years = Number.isFinite(input.years) ? Math.min(100, Math.max(0, input.years)) : 0;
  const independence = Number.isFinite(input.independence)
    ? Math.min(100, Math.max(0, input.independence))
    : 0;
  const [baseLow, baseHigh] = INDICATIVE_MULTIPLES[input.industry] ?? [1.7, 2.7];
  let adj = 0;
  if (years >= 10) adj += 0.25;
  else if (years >= 5) adj += 0.1;
  adj += (independence / 100) * 0.4;
  adj += input.growth === "growing" ? 0.3 : input.growth === "declining" ? -0.4 : 0;
  if (input.customerConcentration === "high") adj -= 0.2;
  else if (input.customerConcentration === "low") adj += 0.1;
  if (input.recurringRevenue === "most") adj += 0.15;
  else if (input.recurringRevenue === "none") adj -= 0.05;
  const multLow = Math.max(0.5, baseLow + adj);
  const multHigh = Math.max(multLow + 0.3, baseHigh + adj);
  const multMid = (multLow + multHigh) / 2;
  return {
    low: input.profit * multLow,
    mid: input.profit * multMid,
    high: input.profit * multHigh,
    multLow,
    multHigh,
    multMid,
  };
}
