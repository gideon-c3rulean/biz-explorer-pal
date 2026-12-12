import { z } from 'zod';
import type { ProductOffer } from './commerce-catalogue';
export const commerceCapacitySchema = z.object({
  planCode: z.string().nullable(), subscriptionId: z.string().nullable(), status: z.string().nullable(),
  periodEnd: z.string().nullable(), slots: z.number().int().nonnegative(), seats: z.number().int().positive(),
  activeListings: z.number().int().nonnegative(), activeUsers: z.number().int().positive(), model: z.string(),
});
export type CommerceCapacity = z.infer<typeof commerceCapacitySchema>;
export function assertPlanFits(offer: ProductOffer, activeListings: number, activeUsers: number) {
  if (!Number.isInteger(activeListings) || activeListings < 0 || activeListings > offer.standardAllowance) throw new Error('Pause listings until your active portfolio fits this plan. No customer data will be deleted.');
  if (!Number.isInteger(activeUsers) || activeUsers < 1 || activeUsers > offer.seats) throw new Error('Remove colleagues until your team fits this plan. Broker ownership stays unchanged.');
}
