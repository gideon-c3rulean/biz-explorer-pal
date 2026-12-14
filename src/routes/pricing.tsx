import { createFileRoute, Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SiteHeader } from '@/components/site/SiteHeader';
import { SiteFooter } from '@/components/site/SiteFooter';
import { MarketSwitcher, useMarket } from '@/components/site/MarketSwitcher';
import { ExpleeOfferCard } from '@/components/site/ExpleeOfferCard';
import { BROKER_SUBSCRIPTION_OFFERS, PRIVATE_SELLER_OFFER } from '@/lib/commerce-catalogue';
import { startCatalogueCheckout, openBillingPortal, changeBrokerSubscription } from '@/lib/explee-commerce.functions';
import { supabase } from '@/integrations/supabase/client';
import { commerceCapacitySchema, type CommerceCapacity } from '@/lib/commerce-capacity';
import { useAuth } from '@/hooks/use-auth';
export const Route = createFileRoute('/pricing')({
  head: () => ({ meta: [
    { title: 'Solo, Growth & Scale broker plans — Utopia.Broker pricing' },
    { name: 'description', content: 'Free broker accounts. Solo A$99, Growth A$199 and Scale A$399 monthly plus GST. Private business listings A$249 including GST for 180 days.' },
    { property: 'og:title', content: 'Broker subscriptions & private listings — Utopia.Broker' },
    { property: 'og:description', content: 'Transparent AUD pricing, active listing slots and self-service business advertising. Free registration without payment details.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
  ], links: [{ rel: 'canonical', href: 'https://utopia.broker/pricing' }] }),
  component: PricingPage,
});
function PricingPage() {
  const { user } = useAuth();
  const { billingCountry: priceCountry } = useMarket();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [capacity, setCapacity] = useState<CommerceCapacity | null>(null);
  const change = useServerFn(changeBrokerSubscription);
  useEffect(() => { if (!user) return; void supabase.rpc('get_commerce_capacity').then(({ data }) => { const parsed = commerceCapacitySchema.safeParse(data); if (parsed.success) setCapacity(parsed.data); }); }, [user?.id]);
  const checkout = useServerFn(startCatalogueCheckout);
  const portal = useServerFn(openBillingPortal);
  async function select(planCode: string) {
    if (!user) { window.location.href = `/auth?mode=signup&account=${planCode === PRIVATE_SELLER_OFFER.code ? 'private_seller' : 'broker'}&redirect=/pricing`; return; }
    setBusy(planCode); setError(null);
    window.__lovableEvents?.track?.('project.checkout_started', { product: planCode, source: 'pricing' });
    try { if (planCode !== PRIVATE_SELLER_OFFER.code && capacity?.subscriptionId && capacity.periodEnd && Date.parse(capacity.periodEnd)>Date.now()) { const result = await change({ data: { planCode } }); setError(result.message); setBusy(null); return; } const result = await checkout({ data: { planCode, countryCode: priceCountry } }); window.location.href = result.url; }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Secure checkout could not start. No payment has been taken.'); setBusy(null); }
  }
  async function manage() {
    setBusy('portal'); setError(null);
    try { const result = await portal(); window.location.href = result.url; }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Billing could not be opened.'); setBusy(null); }
  }
  return <div className="min-h-screen bg-background"><SiteHeader />
    <section className="border-b border-border"><div className="mx-auto max-w-6xl px-5 py-12"><p className="text-sm font-medium text-brand">Utopia.Broker pricing</p><h1 className="mt-3 text-4xl font-medium">Your business. Your next move.</h1><p className="mt-4 max-w-2xl leading-7 text-muted-foreground">Free registration. Transparent subscriptions for brokers. One-time advertising for private business owners. Prices are in Australian dollars (AUD). Brokers worldwide pay in AUD. GST applies to Australian customers only.</p><div className="mt-5"><MarketSwitcher /></div>{priceCountry !== 'AU' && <p className="mt-3 text-sm text-muted-foreground">Local currency prices are not configured. Amounts stay in AUD. GST applies to Australian customers only.</p>}</div></section>
    <main className="mx-auto max-w-6xl px-5 py-10">
      <section className="flex flex-wrap items-center justify-between gap-5 border-b border-border pb-8"><div><h2 className="text-2xl font-semibold">Free broker account</h2><p className="mt-3 max-w-2xl text-muted-foreground">Broker profile, basic dashboard and draft preparation. No payment details required. Publishing requires paid capacity.</p></div><Button asChild><Link to="/auth" search={{ mode: 'signup', account: 'broker', country: priceCountry, redirect: '/onboarding' }}>Join for free</Link></Button></section>
      {error && <p role="alert" className="mt-6 border border-destructive/30 p-4 text-destructive">{error}</p>}
      <section className="py-10"><div className="flex flex-wrap items-center justify-between gap-4"><h2 className="text-2xl font-semibold">Broker subscriptions</h2>{user && <Button variant="outline" disabled={busy === 'portal'} onClick={manage}>Manage existing subscription</Button>}</div><p className="mt-3 text-muted-foreground">One published active listing uses one slot. Drafts, paused and sold listings use none. Cancel at the end of your paid period. Existing customer plans remain unchanged.</p><div className="mt-6 grid gap-5 md:grid-cols-3">{BROKER_SUBSCRIPTION_OFFERS.map(offer => <ExpleeOfferCard key={offer.code} offer={offer} countryCode={priceCountry} busy={busy === offer.code} onSelect={() => select(offer.code)} cta={capacity?.subscriptionId ? capacity.planCode === offer.code ? "Current plan" : "Change to this plan" : "Choose plan"} />)}</div><p className="mt-6 text-sm text-muted-foreground">Charged in AUD · billed by Stripe · cancel anytime. GST applies to Australian customers only.</p></section>
      <section className="border-t border-border py-10"><h2 className="text-2xl font-semibold">Private sellers</h2><div className="mt-6 grid gap-8 md:grid-cols-2"><ExpleeOfferCard offer={PRIVATE_SELLER_OFFER} countryCode={priceCountry} busy={busy === PRIVATE_SELLER_OFFER.code} onSelect={() => select(PRIVATE_SELLER_OFFER.code)} cta="Buy private listing" /><div><h3 className="text-xl font-semibold">Self-service advertising, not brokerage.</h3><p className="mt-4 leading-7 text-muted-foreground">Prepare and approve your advertisement, publish after verified payment, then manage enquiries and performance in your account. You remain responsible for accuracy, authority to advertise and responding to buyers. No sale commission or automatic renewal.</p><Button asChild variant="outline" className="mt-5"><Link to="/explee">Prepare my listing first</Link></Button></div></div></section>
    </main><SiteFooter /></div>;
}
