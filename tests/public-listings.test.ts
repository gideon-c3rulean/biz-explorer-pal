import { describe, expect, test } from 'bun:test';
import { listingPageRange, publicListingsSchema, isDemonstrationListing, publicInventoryOrFilter, selectExampleListings, EXAMPLE_LISTING_PLAN } from '../src/lib/public-listings';
describe('public inventory paging', () => {
  test('pages have 24 non-overlapping entries', () => {
    expect(listingPageRange(1)).toEqual({ from: 0, to: 23 });
    expect(listingPageRange(2)).toEqual({ from: 24, to: 47 });
  });
  test('invalid pages reset to page one', () => {
    expect(publicListingsSchema.parse({ page: -1 }).page).toBe(1);
    expect(publicListingsSchema.parse({ page: '2' }).page).toBe(2);
  });
  test('seeded demonstration inventory is distinguished from ordinary listings', () => {
    expect(isDemonstrationListing('This is a demonstration listing created to showcase how businesses are sold.')).toBe(true);
    expect(isDemonstrationListing('Owner is retiring.')).toBe(false);
    expect(isDemonstrationListing(null)).toBe(false);
  });
  test('public inventory excludes seeded demonstrations and keeps ordinary descriptions', () => {
    const filter = publicInventoryOrFilter();
    expect(filter).toContain('description.is.null');
    expect(filter).toContain('description.not.ilike');
    expect(filter).toContain('This is a demonstration listing created to showcase');
  });
  test('search terms cannot break the demonstration exclusion', () => {
    const filter = publicInventoryOrFilter('cafe"),or(id.eq.1)');
    expect(filter.startsWith('and(')).toBe(true);
    expect(filter).toContain('title.ilike.%cafe or id eq 1%');
    expect(filter).not.toContain('id.eq');
    expect(filter).not.toContain('cafe"');
  });
  test('example listings are a stable eight-listing sample across six markets', () => {
    expect(EXAMPLE_LISTING_PLAN.reduce((sum, plan) => sum + plan.limit, 0)).toBe(8);
    const rows = [
      { country: 'AU', slug: 'b' },
      { country: 'AU', slug: 'a' },
      { country: 'AU', slug: 'c' },
      { country: 'US', slug: 'u2' },
      { country: 'US', slug: 'u1' },
      { country: 'GB', slug: 'uk' },
      { country: 'ZA', slug: 'ignored' },
      { country: 'IE', slug: null },
    ];
    expect(selectExampleListings(rows).map((row) => row.slug)).toEqual(['a', 'b', 'u1', 'u2', 'uk']);
  });
});
