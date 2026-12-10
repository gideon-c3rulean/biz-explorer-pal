import { describe, expect, test } from 'bun:test';
import { marketCollectionAlternates, shouldIndexListingSearch } from '../src/lib/search-indexing';
describe('international search indexing', () => {
 test('filtered search combinations remain out of the index', () => {
  for (const input of [{q:'coffee'},{country:'US'},{industry:'Food & Drink'},{state:'NY'},{franchise:true},{price_min:0},{price_max:100000},{sort:'price_asc' as const}]) expect(shouldIndexListingSearch(input)).toBe(false);
 });
 test('unfiltered pagination can be indexed', () => { expect(shouldIndexListingSearch({page:2})).toBe(true); });
 test('country collections target English in each market without invented translations', () => {
  const links=marketCollectionAlternates();
  expect(links.find(link=>link.hreflang==='en-US')?.href).toBe('https://utopia.broker/businesses-for-sale/united-states');
  expect(links.find(link=>link.hreflang==='en-GB')?.href).toBe('https://utopia.broker/businesses-for-sale/united-kingdom');
  expect(links.some(link=>link.hreflang==='id-ID')).toBe(false);
 });
 test('country alternates keep pagination aligned', () => { expect(marketCollectionAlternates(2).every(link=>link.href.endsWith('?page=2'))).toBe(true); });
});