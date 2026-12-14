import { z } from 'zod';

export const LISTINGS_PAGE_SIZE = 24;
export const publicListingsSchema = z.object({
  page: z.coerce.number().int().min(1).max(2000).catch(1).default(1),
  q: z.string().max(160).optional(),
  country: z.string().regex(/^[A-Z]{2}$/).optional(),
  industry: z.string().max(160).optional(),
  state: z.string().max(100).optional(),
  franchise: z.boolean().optional(),
  price_min: z.number().nonnegative().optional(),
  price_max: z.number().nonnegative().optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc']).optional(),
});
export type PublicListingsInput = z.input<typeof publicListingsSchema>;
export function listingPageRange(page: number) {
  const safePage = publicListingsSchema.parse({ page }).page;
  const from = (safePage - 1) * LISTINGS_PAGE_SIZE;
  return { from, to: from + LISTINGS_PAGE_SIZE - 1 };
}
/** Seeded inventory is identified by this sentence in the description. There is no is_demo column. */
export const DEMONSTRATION_MARKER = 'This is a demonstration listing created to showcase';

export const EXAMPLE_LISTING_LABEL = 'Example listing — not for sale';
export const EXAMPLE_LISTING_BANNER =
  'Example listing. This business is fictional and shown to demonstrate how your listing would look. No enquiries are monitored.';

/** Curated fictional samples: 2 AU, 2 US, and one each for UK, Canada, New Zealand and Ireland. */
export const EXAMPLE_LISTING_PLAN = [
  { country: 'AU', limit: 2 },
  { country: 'US', limit: 2 },
  { country: 'GB', limit: 1 },
  { country: 'CA', limit: 1 },
  { country: 'NZ', limit: 1 },
  { country: 'IE', limit: 1 },
] as const;

export function isDemonstrationListing(description: string | null | undefined) {
  return description?.includes(DEMONSTRATION_MARKER) ?? false;
}

/**
 * PostgREST logic tree for public inventory.
 * Keeps rows whose description is null or is not the seeded demonstration sentence.
 * A search term, already stripped of filter syntax, is AND-ed in the same tree so it
 * does not replace the exclusion (supabase-js sends a single `or` parameter).
 */
export function publicInventoryOrFilter(term?: string) {
  const exclusion = `or(description.is.null,description.not.ilike."%${DEMONSTRATION_MARKER}%")`;
  const cleaned = term?.replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return `description.is.null,description.not.ilike."%${DEMONSTRATION_MARKER}%"`;
  const search = `or(title.ilike.%${cleaned}%,summary.ilike.%${cleaned}%,description.ilike.%${cleaned}%)`;
  return `and(${exclusion},${search})`;
}

export function selectExampleListings<T extends { country: string | null; slug: string | null }>(rows: T[]) {
  const picked: T[] = [];
  for (const plan of EXAMPLE_LISTING_PLAN) {
    const matches = rows
      .filter((row) => row.country === plan.country && row.slug)
      .sort((a, b) => (a.slug ?? '').localeCompare(b.slug ?? ''));
    picked.push(...matches.slice(0, plan.limit));
  }
  return picked;
}
