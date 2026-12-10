import { isDemonstrationListing } from './public-listings';

export type GrowthRecords = {
  profiles: { user_id: string; country: string; company_name: string | null }[];
  branding: { user_id: string; published: boolean }[];
  listings: { owner_id: string; status: string; description: string | null }[];
  purchases: { user_id: string; currency: string | null; amount_cents: number; status: string }[];
  subscriptions: { user_id: string; plan_code: string; status: string }[];
  leads: { user_id: string; source: string; utm_source: string | null; created_at: string }[];
};

/** Lifetime broker cohorts, not a sequential event funnel or verified MRR. */
export function summarizeBrokerGrowth(records: GrowthRecords) {
  const brokers = new Map(records.profiles.map(p => [p.user_id, p]));
  const branded = new Set(records.branding.filter(b => b.published).map(b => b.user_id));
  const published = new Set(records.listings.filter(l => l.status === 'active' && !isDemonstrationListing(l.description)).map(l => l.owner_id));
  const paid = new Set(records.purchases.filter(p => p.status === 'paid' && brokers.has(p.user_id)).map(p => p.user_id));
  const active = new Set(records.subscriptions.filter(s => s.status === 'active' && brokers.has(s.user_id)).map(s => s.user_id));
  const firstTouch = new Map<string, string>();
  for (const lead of [...records.leads].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    if (!firstTouch.has(lead.user_id)) firstTouch.set(lead.user_id, lead.utm_source?.trim() || lead.source?.trim() || 'Unattributed');
  }
  const revenue = new Map<string, { country: string; channel: string; currency: string; amountMinor: number; payments: number }>();
  for (const purchase of records.purchases) {
    const broker = brokers.get(purchase.user_id);
    if (!broker || purchase.status !== 'paid') continue;
    const country = broker.country || 'Unknown';
    const channel = firstTouch.get(purchase.user_id) ?? 'Unattributed';
    const currency = purchase.currency?.trim().toUpperCase() || 'UNKNOWN';
    const key = JSON.stringify([country, channel, currency]);
    const row = revenue.get(key) ?? { country, channel, currency, amountMinor: 0, payments: 0 };
    row.amountMinor += purchase.amount_cents;
    row.payments += 1;
    revenue.set(key, row);
  }
  const distribution = new Map<string, { plan: string; status: string; subscriptions: number }>();
  for (const sub of records.subscriptions) {
    if (!brokers.has(sub.user_id)) continue;
    const key = JSON.stringify([sub.plan_code, sub.status]);
    const row = distribution.get(key) ?? { plan: sub.plan_code, status: sub.status, subscriptions: 0 };
    row.subscriptions += 1;
    distribution.set(key, row);
  }
  return {
    brokers: brokers.size,
    profileComplete: [...brokers.values()].filter(p => p.company_name?.trim()).length,
    branded: [...brokers.keys()].filter(id => branded.has(id)).length,
    publishing: [...brokers.keys()].filter(id => published.has(id)).length,
    paidBrokers: paid.size,
    activeSubscribers: active.size,
    freeToPaidPercent: brokers.size ? paid.size / brokers.size * 100 : 0,
    revenue: [...revenue.values()].sort((a, b) => a.country.localeCompare(b.country) || a.currency.localeCompare(b.currency) || a.channel.localeCompare(b.channel)),
    distribution: [...distribution.values()].sort((a, b) => a.plan.localeCompare(b.plan) || a.status.localeCompare(b.status)),
  };
}