import { describe, expect, test } from 'bun:test';
import {
  BROKER_SUBSCRIPTION_OFFERS,
  PRIVATE_SELLER_OFFER,
  getProductOffer,
  offerPriceInCountry,
  requireProductOffer,
} from '../src/lib/commerce-catalogue';

 describe('authoritative Explee product offers', () => {
  test('private seller single listing remains A$200 ex GST and A$220 including GST for 90 days', () => {
    const price = offerPriceInCountry(PRIVATE_SELLER_OFFER, 'AU');
    expect(PRIVATE_SELLER_OFFER.priceAudCentsExTax).toBe(20000);
    expect(price.exTax).toBe(20000);
    expect(price.includingTax).toBe(22000);
    expect(PRIVATE_SELLER_OFFER.publicationDays).toBe(90);
    expect(PRIVATE_SELLER_OFFER.renewsMonthly).toBe(false);
  });

  test('private listing is explicitly advertising, not full-service brokerage or a guaranteed outcome', () => {
    expect(PRIVATE_SELLER_OFFER.excludes.join(' ')).toContain('not a full-service brokerage engagement');
    expect(PRIVATE_SELLER_OFFER.excludes.join(' ')).toContain('No guaranteed buyer');
  });

  test('published broker tier prices and allowances are unchanged', () => {
    expect(BROKER_SUBSCRIPTION_OFFERS.map((offer) => [offer.code, offer.priceAudCentsExTax, offer.standardAllowance, offer.boostedAllowance])).toEqual([
      ['sub-base', 20000, 10, 0],
      ['sub-standard', 50000, 25, 0],
      ['sub-pro', 110000, 50, 10],
      ['sub-boosted', 250000, 100, 50],
    ]);
  });

  test('monthly subscriptions disclose renewal, cancellation, credit expiry and boosted allowance', () => {
    for (const offer of BROKER_SUBSCRIPTION_OFFERS) {
      expect(offer.billingFrequency).toBe('monthly');
      expect(offer.renewsMonthly).toBe(true);
      expect(offer.cancellation).toContain('end of the paid month');
      expect(offer.rollover).toContain('12 months');
      expect(offer.includes.join(' ')).toContain(`${offer.standardAllowance} standard listing credits`);
    }
  });

  test('unknown products fail closed instead of creating a bespoke package', () => {
    expect(getProductOffer('custom-negotiated')).toBeNull();
    expect(() => requireProductOffer('custom-negotiated')).toThrow('Unknown product');
  });
});
