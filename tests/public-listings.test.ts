import { describe, expect, test } from 'bun:test';
import { listingPageRange, publicListingsSchema, isDemonstrationListing } from '../src/lib/public-listings';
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
  });
});
