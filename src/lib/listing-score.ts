// Deterministic listing quality score (0–100) with actionable tips.
// Weights reflect what actually drives buyer enquiries on business-for-sale
// marketplaces: photos, a substantial description, price transparency and
// verifiable financials.

export type ScoreInput = {
  title?: string | null;
  summary?: string | null;
  description?: string | null;
  image_url?: string | null;
  images?: string[] | null;
  price_label?: string | null;
  price_cents?: number | null;
  revenue_cents?: number | null;
  ebitda_cents?: number | null;
  employees?: number | null;
  established_year?: number | null;
  location_city?: string | null;
};

export type ListingScore = {
  score: number; // 0–100
  grade: "A" | "B" | "C" | "D";
  tips: string[]; // ordered by impact, empty when nothing to improve
};

export function scoreListing(l: ScoreInput): ListingScore {
  let score = 0;
  const tips: string[] = [];

  // Photos — up to 25
  const photoCount = (l.images?.length ?? 0) || (l.image_url ? 1 : 0);
  if (photoCount >= 3) score += 25;
  else if (photoCount === 2) score += 18;
  else if (photoCount === 1) {
    score += 10;
    tips.push("Add 2+ more photos — listings with 3+ photos get significantly more enquiries.");
  } else {
    tips.push("Add photos — listings without images are routinely skipped by buyers.");
  }

  // Description — up to 20
  const descLen = l.description?.trim().length ?? 0;
  if (descLen >= 600) score += 20;
  else if (descLen >= 300) {
    score += 12;
    tips.push("Expand the description past ~600 characters: cover operations, staffing, lease and growth levers.");
  } else if (descLen > 0) {
    score += 6;
    tips.push("The description is thin — serious buyers want operations, lease terms and reason for sale.");
  } else {
    tips.push("Write a full description — it's the first thing a qualified buyer reads.");
  }

  // Headline summary — 10
  if (l.summary?.trim()) score += 10;
  else tips.push("Add a one-line summary — it's shown on every search card.");

  // Price transparency — 15
  if (l.price_cents || l.price_label?.trim()) score += 15;
  else tips.push("Set a price or price guide — 'P.O.A' listings convert fewer enquiries.");

  // Financials — 15 (revenue 8, EBITDA 7)
  if (l.revenue_cents) score += 8;
  else tips.push("Add annual revenue — buyers filter on it and it builds trust.");
  if (l.ebitda_cents) score += 7;
  else tips.push("Add EBITDA/owner earnings — the number every buyer values on.");

  // Profile facts — 5 each
  if (l.employees != null) score += 5;
  else tips.push("Add employee count.");
  if (l.established_year != null) score += 5;
  else tips.push("Add the year established — tenure supports the asking multiple.");
  if (l.location_city?.trim()) score += 5;
  else tips.push("Add a suburb/city so local buyers can find it.");

  const grade: ListingScore["grade"] = score >= 85 ? "A" : score >= 65 ? "B" : score >= 45 ? "C" : "D";
  return { score, grade, tips };
}

export const GRADE_STYLES: Record<ListingScore["grade"], string> = {
  A: "bg-green-100 text-green-700",
  B: "bg-brand/10 text-brand",
  C: "bg-amber-100 text-amber-700",
  D: "bg-red-100 text-red-700",
};
