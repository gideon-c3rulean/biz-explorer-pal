import { describe, expect, test } from 'bun:test';
import { summarizeBrokerGrowth, type GrowthRecords } from '../src/lib/admin-growth';

const records: GrowthRecords = {
  profiles: [{ user_id: 'a', country: 'AU', company_name: 'Alpha' }, { user_id: 'b', country: 'US', company_name: null }],
  branding: [{ user_id: 'a', published: true }],
  listings: [{ owner_id: 'a', status: 'active', description: 'This is a demonstration listing created to showcase the platform' }, { owner_id: 'b', status: 'draft', description: null }],
  purchases: [
    { user_id: 'a', currency: 'AUD', amount_cents: 20000, status: 'paid' },
    { user_id: 'a', currency: 'USD', amount_cents: 13200, status: 'paid' },
    { user_id: 'a', currency: 'AUD', amount_cents: 999, status: 'pending' },
    { user_id: 'outside', currency: 'AUD', amount_cents: 100000, status: 'paid' },
  ],
  subscriptions: [{ user_id: 'a', plan_code: 'sub-base', status: 'active' }, { user_id: 'b', plan_code: 'sub-pro', status: 'canceled' }],
  leads: [{ user_id: 'a', source: 'website', utm_source: 'later', created_at: '2026-12-09' }, { user_id: 'a', source: 'website', utm_source: 'google', created_at: '2026-12-01' }],
};
describe('record-backed broker administration', () => {
  test('never adds different currencies or pending and non-broker payments', () => {
    expect(summarizeBrokerGrowth(records).revenue).toEqual([
      { country: 'AU', channel: 'google', currency: 'AUD', amountMinor: 20000, payments: 1 },
      { country: 'AU', channel: 'google', currency: 'USD', amountMinor: 13200, payments: 1 },
    ]);
  });
  test('demonstrations and drafts do not count as publishing brokers', () => {
    expect(summarizeBrokerGrowth(records).publishing).toBe(0);
    expect(summarizeBrokerGrowth({ ...records, listings: [{ owner_id: 'b', status: 'active', description: 'Real listing' }] }).publishing).toBe(1);
  });
  test('free-to-paid conversion counts unique brokers, not transactions', () => {
    expect(summarizeBrokerGrowth(records).freeToPaidPercent).toBe(50);
    expect(summarizeBrokerGrowth(records).paidBrokers).toBe(1);
  });
  test('missing currency and acquisition evidence remain unknown', () => {
    const result = summarizeBrokerGrowth({ ...records, leads: [], purchases: [{ user_id: 'b', currency: null, amount_cents: 123, status: 'paid' }] });
    expect(result.revenue).toEqual([{ country: 'US', channel: 'Unattributed', currency: 'UNKNOWN', amountMinor: 123, payments: 1 }]);
  });
  test('subscription statuses stay distinct and only active subscribers count', () => {
    const result = summarizeBrokerGrowth(records);
    expect(result.activeSubscribers).toBe(1);
    expect(result.distribution).toEqual([{ plan: 'sub-base', status: 'active', subscriptions: 1 }, { plan: 'sub-pro', status: 'canceled', subscriptions: 1 }]);
  });
  test('empty records report zero conversion rather than a fabricated rate', () => {
    expect(summarizeBrokerGrowth({ profiles: [], branding: [], listings: [], purchases: [], subscriptions: [], leads: [] }).freeToPaidPercent).toBe(0);
  });
});