import { queryOptions } from '@tanstack/react-query';
import { getExampleListings, getPublicListings } from './public-listings.functions';
import type { PublicListingsInput } from './public-listings';
export const publicListingsOptions = (input: PublicListingsInput) => queryOptions({
  queryKey: ['public-listings', input],
  queryFn: () => getPublicListings({ data: input }),
  staleTime: 60_000,
});
export const exampleListingsOptions = () => queryOptions({
  queryKey: ['example-listings'],
  queryFn: () => getExampleListings(),
  staleTime: 60_000,
});
