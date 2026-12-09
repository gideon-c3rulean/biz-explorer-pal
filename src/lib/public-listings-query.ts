import { queryOptions } from '@tanstack/react-query';
import { getPublicListings } from './public-listings.functions';
import type { PublicListingsInput } from './public-listings';
export const publicListingsOptions = (input: PublicListingsInput) => queryOptions({
  queryKey: ['public-listings', input],
  queryFn: () => getPublicListings({ data: input }),
  staleTime: 60_000,
});
