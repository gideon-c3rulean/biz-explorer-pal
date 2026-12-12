import { describe, expect, test } from 'bun:test';
import {
  brokerIdentificationSchema,
  buildPrivateListingPreview,
  centsToMajorUnits,
  customerTypeSchema,
  expleeSessionPayloadSchema,
  generatedPrivateListingSchema,
  majorUnitsToCents,
  privateListingInputSchema,
} from '../src/lib/explee';

const sellerInput = privateListingInputSchema.parse({
  businessName: 'Harbour Coffee Roasters',
  ownerName: 'Alex Owner',
  email: 'ALEX@EXAMPLE.COM',
  country: 'au',
  locationCity: 'Newcastle',
  locationState: 'NSW',
  industry: 'Food manufacturing',
  description: 'Wholesale coffee roasting business supplied by the owner.',
  askingPriceCents: 25000000,
  revenueCents: 50000000,
  ebitdaCents: 8000000,
  employees: 4,
  establishedYear: 2018,
  isConfidential: false,
});

const generated = generatedPrivateListingSchema.parse({
  title: 'Wholesale Coffee Roasting Business in Newcastle',
  description: 'A wholesale coffee roasting opportunity presented from owner-supplied information.',
  industry: 'Food manufacturing',
  highlights: ['Wholesale roasting focus', 'Newcastle location'],
  searchKeywords: ['coffee roasting', 'wholesale food business'],
  seoTitle: 'Coffee Roasting Business for Sale | Newcastle',
  seoDescription: 'Review this owner-supplied wholesale coffee roasting business opportunity in Newcastle, NSW.',
  completenessChecks: ['Confirm customer concentration before publication.'],
});

describe('Explee customer selection', () => {
  test('supports exactly the broker and private-seller journeys', () => {
    expect(customerTypeSchema.parse('broker')).toBe('broker');
    expect(customerTypeSchema.parse('private_seller')).toBe('private_seller');
    expect(customerTypeSchema.safeParse('partner').success).toBe(false);
  });

  test('accepts a lightweight independent broker identification', () => {
    const result = brokerIdentificationSchema.parse({
      brokerName: 'Jordan Broker',
      firmName: 'Harbour Advisory',
      country: 'gb',
      email: 'JORDAN@EXAMPLE.COM',
      website: '',
      brokerType: 'independent',
    });
    expect(result.country).toBe('GB');
    expect(result.email).toBe('jordan@example.com');
    expect(result.activeListings).toBeUndefined();
  });
});

describe('private listing preparation', () => {
  test('converts entered major currency units to cents without losing the supplied amount', () => {
    expect(majorUnitsToCents('250000')).toBe(25_000_000);
    expect(majorUnitsToCents('500000')).toBe(50_000_000);
    expect(majorUnitsToCents('80000')).toBe(8_000_000);
    expect(majorUnitsToCents('1234.56')).toBe(123_456);
    expect(majorUnitsToCents('')).toBeNull();
    expect(centsToMajorUnits(25_000_000)).toBe('250000');
  });

  test('preserves every supplied financial and business fact separately from generated copy', () => {
    const preview = buildPrivateListingPreview(sellerInput, generated);
    expect(preview.suppliedFacts.askingPriceCents).toBe(25000000);
    expect(preview.suppliedFacts.revenueCents).toBe(50000000);
    expect(preview.suppliedFacts.ebitdaCents).toBe(8000000);
    expect(preview.suppliedFacts.employees).toBe(4);
    expect(preview.suppliedFacts.establishedYear).toBe(2018);
    expect(preview.publicationStatus).toBe('preview_only');
    expect(preview.completenessChecks).not.toContain('No asking price or transaction terms supplied.');
    expect(preview.completenessChecks).not.toContain('No financial figures or trading history supplied.');
  });

  test('does not allow AI output to replace supplied financial figures', () => {
    const changed = { ...generated, description: 'Generated descriptive copy only.' };
    const preview = buildPrivateListingPreview(sellerInput, changed);
    expect(preview.suppliedFacts.revenueCents).toBe(sellerInput.revenueCents);
    expect(preview).not.toHaveProperty('revenueCents');
  });

  test('rejects negative asking prices and invalid employee counts', () => {
    expect(privateListingInputSchema.safeParse({ ...sellerInput, askingPriceCents: -1 }).success).toBe(false);
    expect(privateListingInputSchema.safeParse({ ...sellerInput, employees: -1 }).success).toBe(false);
  });
});

describe('private onboarding payloads', () => {
  test('rejects unknown fields instead of silently persisting arbitrary data', () => {
    expect(expleeSessionPayloadSchema.safeParse({ privateSeller: {}, isPaid: true }).success).toBe(false);
  });

  test('cannot store paid, published or entitlement state in the browser-controlled payload', () => {
    expect(expleeSessionPayloadSchema.safeParse({
      privateSeller: { vendorApprovedAt: new Date().toISOString(), paymentStatus: 'paid' },
    }).success).toBe(false);
  });
});
