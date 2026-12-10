import type { summarizeBrokerGrowth } from '@/lib/admin-growth';
import { SUB_PLANS } from '@/lib/plans';

type Growth = ReturnType<typeof summarizeBrokerGrowth>;
function revenueLabel(amount: number, currency: string) {
  if (currency === 'UNKNOWN') return `${amount} stored units · unknown currency`;
  try { return new Intl.NumberFormat('en', { style: 'currency', currency }).format(amount / (currency === 'IDR' ? 1 : 100)); }
  catch { return `${amount} stored units · ${currency}`; }
}
export function AdminGrowthReport({ growth }: { growth: Growth }) {
  const cohorts = [['Broker accounts', growth.brokers], ['Brokerage details', growth.profileComplete], ['Published firm pages', growth.branded], ['Publishing brokers', growth.publishing], ['Paying brokers', growth.paidBrokers], ['Active subscribers', growth.activeSubscribers]] as const;
  return <>
    <section className="py-8 border-b border-border" aria-labelledby="activation-heading">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6"><h2 id="activation-heading" className="text-xl font-semibold">Broker activation</h2><p className="text-sm text-muted-foreground">Lifetime free-to-paid: <strong className="text-foreground">{growth.freeToPaidPercent.toFixed(1)}%</strong></p></div>
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-x-6 gap-y-5">{cohorts.map(([label, count]) => <div key={label}><p className="text-xs text-muted-foreground">{label}</p><p className="text-3xl font-semibold mt-2 tabular-nums">{count}</p></div>)}</div>
      <p className="text-xs text-muted-foreground mt-5">Current broker records, not a sequential visitor funnel. Publication excludes demonstration deals. Paying brokers have at least one recorded paid purchase.</p>
    </section>
    <section className="py-8 border-b border-border" aria-labelledby="market-revenue-heading">
      <h2 id="market-revenue-heading" className="text-xl font-semibold mb-2">Broker revenue by country & channel</h2>
      <p className="text-xs text-muted-foreground mb-5">Lifetime recorded payments grouped by current broker country and earliest saved acquisition source. Currencies remain separate; these totals are not MRR or net revenue.</p>
      {growth.revenue.length === 0 ? <p className="text-muted-foreground">No recorded broker payments.</p> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-border">{['Country', 'Acquisition source', 'Currency', 'Recorded amount', 'Payments'].map(label => <th key={label} className="text-left p-3 whitespace-nowrap">{label}</th>)}</tr></thead><tbody>{growth.revenue.map(row => <tr key={JSON.stringify([row.country, row.channel, row.currency])} className="border-b border-border"><td className="p-3">{row.country}</td><td className="p-3 break-words max-w-48">{row.channel}</td><td className="p-3">{row.currency}</td><td className="p-3 whitespace-nowrap tabular-nums">{revenueLabel(row.amountMinor, row.currency)}</td><td className="p-3 tabular-nums">{row.payments}</td></tr>)}</tbody></table></div>}
    </section>
    <section className="py-8 border-b border-border" aria-labelledby="subscriptions-heading">
      <h2 id="subscriptions-heading" className="text-xl font-semibold mb-5">Broker subscription distribution</h2>
      {growth.distribution.length === 0 ? <p className="text-muted-foreground">No broker subscriptions recorded.</p> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-border">{['Plan', 'Recorded status', 'Subscriptions'].map(label => <th key={label} className="text-left p-3">{label}</th>)}</tr></thead><tbody>{growth.distribution.map(row => <tr key={JSON.stringify([row.plan, row.status])} className="border-b border-border"><td className="p-3">{SUB_PLANS.find(plan => plan.code === row.plan)?.name ?? row.plan}</td><td className="p-3">{row.status}</td><td className="p-3 tabular-nums">{row.subscriptions}</td></tr>)}</tbody></table></div>}
    </section>
  </>;
}
