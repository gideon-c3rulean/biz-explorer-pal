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
export function isDemonstrationListing(description: string | null) {
  return description?.includes('This is a demonstration listing created to showcase') ?? false;
}
