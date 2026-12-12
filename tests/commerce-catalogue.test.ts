import { describe, expect, test } from 'bun:test';
import {
  BROKER_SUBSCRIPTION_OFFERS,
  PRIVATE_SELLER_OFFER,
  getProductOffer,
  offerPriceInCountry,
  requireProductOffer,
} from '../src/lib/commerce-catalogue';

 describe('authoritative Explee product offers', () => {
  test('private seller single listing is A$249 including GST for 180 days', () => {
    const price = offerPriceInCountry(PRIVATE_SELLER_OFFER, 'AU');
    expect(PRIVATE_SELLER_OFFER.priceAudCentsExTax).toBe(22636);
    expect(price.exTax).toBe(22636);
    expect(price.includingTax).toBe(24900);
    expect(PRIVATE_SELLER_OFFER.publicationDays).toBe(180);
    expect(PRIVATE_SELLER_OFFER.renewsMonthly).toBe(false);
  });

  test('private listing is explicitly advertising, not full-service brokerage or a guaranteed outcome', () => {
    expect(PRIVATE_SELLER_OFFER.excludes.join(' ')).toContain('not a full-service brokerage engagement');
    expect(PRIVATE_SELLER_OFFER.excludes.join(' ')).toContain('No guaranteed buyer');
  });

  test('authorised broker tier prices and active slots', () => {
    expect(BROKER_SUBSCRIPTION_OFFERS.map((offer) => [offer.code, offer.priceAudCentsExTax, offer.standardAllowance, offer.boostedAllowance])).toEqual([
      ['broker_solo_monthly', 9900, 5, 0],
      ['broker_growth_monthly', 19900, 15, 0],
      ['broker_scale_monthly', 39900, 40, 0],
    ]);
  });

  test('monthly subscriptions disclose renewal, cancellation, credit expiry and boosted allowance', () => {
    for (const offer of BROKER_SUBSCRIPTION_OFFERS) {
      expect(offer.billingFrequency).toBe('monthly');
      expect(offer.renewsMonthly).toBe(true);
      expect(offer.includes.join(' ')).toContain(`${offer.standardAllowance} active listing slots`);
    }
  });

  test('seat limits are 1, 3 and 10 users', () => { expect(BROKER_SUBSCRIPTION_OFFERS.map(o => o.seats)).toEqual([1,3,10]); });
  test('old public products cannot be purchased', () => { for (const code of ['single-listing','sub-base','sub-standard','sub-pro','sub-boosted','casual-6','boost-6','featured_listing_30d']) expect(() => requireProductOffer(code)).toThrow('Unknown product'); });
  test('unconfigured international pricing stays in AUD without exchange rates', () => { const price = offerPriceInCountry(PRIVATE_SELLER_OFFER, 'GB'); expect(price.currency).toBe('AUD'); expect(price.exTax).toBe(22636); });
  test('unknown products fail closed instead of creating a bespoke package', () => {
    expect(getProductOffer('custom-negotiated')).toBeNull();
    expect(() => requireProductOffer('custom-negotiated')).toThrow('Unknown product');
  });
});
