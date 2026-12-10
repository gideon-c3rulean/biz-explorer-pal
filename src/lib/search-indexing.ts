import { ENABLED_COUNTRIES, countrySlug } from './geo';
import { SITE_URL } from './i18n';
import type { PublicListingsInput } from './public-listings';

export function shouldIndexListingSearch(input: PublicListingsInput) {
 return !Object.entries(input).some(([key, value]) => key !== 'page' && value !== undefined && value !== '' && value !== false);
}
// These are English country collections, not translated versions of listing details.
export function marketCollectionAlternates(page = 1) {
 const suffix = page > 1 ? `?page=${page}` : '';
 return [
  ...ENABLED_COUNTRIES.map(country => ({ rel: 'alternate', hreflang: `en-${country.code}`, href: `${SITE_URL}/businesses-for-sale/${countrySlug(country)}${suffix}` })),
  { rel: 'alternate', hreflang: 'x-default', href: `${SITE_URL}/listings${suffix}` },
 ];
}