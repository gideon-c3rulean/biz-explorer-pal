import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { ArrowRight, BookOpenCheck, Building2, FileSpreadsheet, Files, Play, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ENABLED_COUNTRIES } from '@/lib/geo';
import { BROKER_SUBSCRIPTION_OFFERS, formatPayable, offerPriceInCountry } from '@/lib/commerce-catalogue';
import { localPriceEstimate } from '@/lib/display-fx';
import { useAudRates } from '@/components/site/AudRates';
import { brokerIdentificationSchema, type BrokerIdentification, type ExpleeSessionView } from '@/lib/explee';
import { recordExpleeBrokerWorkspacePreview, saveExpleeBrokerIdentification } from '@/lib/explee.functions';
import { startExpleeCheckout } from '@/lib/explee-commerce.functions';
import { planCta } from '@/lib/pricing-presentation';
import { ExpleeOfferCard } from './ExpleeOfferCard';

const brokerTypes: Array<[BrokerIdentification['brokerType'], string]> = [
  ['independent', 'Independent broker'],
  ['small_brokerage', 'Small brokerage'],
  ['multi_broker', 'Multi-broker firm'],
  ['franchise_network', 'Franchise or network'],
  ['other_intermediary', 'Other professional intermediary'],
];

export function ExpleeBrokerJourney({ session, userId }: { session: ExpleeSessionView; userId: string | null }) {
  const rates = useAudRates();
  const saved = session.payload.broker?.identification;
  const [form, setForm] = useState<BrokerIdentification>({
    brokerName: saved?.brokerName ?? '',
    firmName: saved?.firmName ?? '',
    country: saved?.country ?? session.country,
    email: saved?.email ?? '',
    website: saved?.website ?? '',
    brokerType: saved?.brokerType ?? 'independent',
    activeListings: saved?.activeListings,
  });
  const [identified, setIdentified] = useState(Boolean(saved?.brokerName && saved?.firmName));
  const [busy, setBusy] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const nav = useNavigate();
  const saveIdentification = useServerFn(saveExpleeBrokerIdentification);
  const recordPreview = useServerFn(recordExpleeBrokerWorkspacePreview);
  const checkout = useServerFn(startExpleeCheckout);

  useEffect(() => {
    if (identified) window.__lovableEvents?.track?.('project.pricing_viewed', { customer_type: 'broker', source: 'explee' });
  }, [identified]);

  function identificationStarted() {
    if (started.current) return;
    started.current = true;
    window.__lovableEvents?.track?.('project.business_identification_started', { customer_type: 'broker', source: 'explee' });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const parsed = brokerIdentificationSchema.parse({
        ...form,
        activeListings: form.activeListings === undefined ? undefined : Number(form.activeListings),
      });
      await saveIdentification({ data: parsed });
      window.__lovableEvents?.track?.('project.business_identification_completed', { customer_type: 'broker', source: 'explee', country: parsed.country });
      setIdentified(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Check your details and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function previewWorkspace() {
    await recordPreview();
    window.__lovableEvents?.track?.('project.broker_workspace_previewed', { source: 'explee' });
  }

  async function beginCheckout(planCode: string) {
    setError(null);
    if (!userId) {
      nav({ to: '/auth', search: { mode: 'signup', account: 'broker', country: form.country, redirect: '/explee', source: 'explee' } });
      return;
    }
    setCheckoutBusy(planCode);
    try {
      window.__lovableEvents?.track?.('project.checkout_started', { customer_type: 'broker', source: 'explee', product: planCode });
      const result = await checkout({ data: { customerType: 'broker', planCode, countryCode: form.country } });
      window.location.href = result.url;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Checkout could not be started. No payment has been taken.');
      setCheckoutBusy(null);
    }
  }

  if (!identified) {
    return (
      <section className="mx-auto max-w-3xl px-5 py-12">
        <p className="text-sm font-medium text-brand">Business broker journey</p>
        <h2 className="mt-3 text-3xl font-medium tracking-tight">Tell us about your brokerage.</h2>
        <p className="mt-3 text-muted-foreground">Only the details needed to set up your workspace and show the right existing products.</p>
        <div className="mt-6 border-y border-border py-4 text-sm leading-7"><p>Free account — no payment details or published listings.</p>{BROKER_SUBSCRIPTION_OFFERS.map((offer) => { const aud = offerPriceInCountry(offer, form.country); const local = localPriceEstimate(aud.includingTax, form.country, rates); return <p key={offer.code}>{offer.name}: {local ? `≈ ${local.local}/month · exact ${formatPayable(aud.includingTax)} AUD` : `${formatPayable(aud.exTax)}/month${form.country === 'AU' ? ' + GST' : ' AUD, no GST'}`} · {offer.seats} user{offer.seats === 1 ? '' : 's'} · {offer.standardAllowance} active slots</p>; })}</div>
        <form onSubmit={submit} onFocusCapture={identificationStarted} className="mt-8 grid gap-5 rounded-lg border border-border bg-card p-6">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Broker name"><Input required maxLength={120} value={form.brokerName} onChange={(e) => setForm({ ...form, brokerName: e.target.value })} /></Field>
            <Field label="Brokerage or firm name"><Input required maxLength={160} value={form.firmName} onChange={(e) => setForm({ ...form, firmName: e.target.value })} /></Field>
            <Field label="Country"><select className="h-10 rounded-md border border-input bg-background px-3" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })}>{ENABLED_COUNTRIES.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}</select></Field>
            <Field label="Email"><Input required type="email" maxLength={255} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Website (optional)"><Input type="url" placeholder="https://" value={form.website ?? ''} onChange={(e) => setForm({ ...form, website: e.target.value })} /></Field>
            <Field label="Active listings (optional)"><Input type="number" min={0} max={10000} value={form.activeListings ?? ''} onChange={(e) => setForm({ ...form, activeListings: e.target.value === '' ? undefined : Number(e.target.value) })} /></Field>
          </div>
          <Field label="How would you describe the business?"><select className="h-10 rounded-md border border-input bg-background px-3" value={form.brokerType} onChange={(e) => setForm({ ...form, brokerType: e.target.value as BrokerIdentification['brokerType'] })}>{brokerTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button disabled={busy} className="bg-brand text-brand-foreground hover:bg-brand/90">{busy ? 'Saving…' : 'Continue to your workspace'}<ArrowRight className="size-4" /></Button>
        </form>
      </section>
    );
  }

  return (
    <>
      <section className="mx-auto max-w-6xl px-5 py-12">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-sm font-medium text-brand">Your broker workspace</p>
            <h2 className="mt-3 text-3xl font-medium tracking-tight">Try the real product before choosing a plan.</h2>
            <p className="mt-3 max-w-2xl text-muted-foreground">The interactive demo uses fictional sample data. Your own portfolio, buyer book and deal materials become available in your account.</p>
          </div>
          <Button asChild size="lg" className="bg-brand text-brand-foreground hover:bg-brand/90"><Link to="/demo" onClick={previewWorkspace}><Play className="size-4" />Open interactive demo</Link></Button>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {([
            { icon: FileSpreadsheet, title: 'Portfolio import', text: 'CSV or Excel, column mapping, validation and private drafts.', to: '/import-listings' },
            { icon: Users, title: 'Buyer Book', text: 'Upload buyer criteria and compare them with your listings.', to: '/buyer-book' },
            { icon: Files, title: 'AI Deal Desk', text: 'Review teasers, financial workbooks and information memorandums.', to: '/deal-desk' },
            { icon: BookOpenCheck, title: 'Enquiries and reporting', text: 'Manage buyer conversations and export vendor reporting.', to: '/dashboard' },
          ] as const).map((item) => (
            <div key={item.title} className="rounded-lg border border-border bg-card p-5">
              <item.icon className="size-5 text-brand" />
              <h3 className="mt-4 font-semibold">{item.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.text}</p>
              {userId ? <Link to={item.to} className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand">Open workspace<ArrowRight className="size-3.5" /></Link> : <p className="mt-4 text-xs text-muted-foreground">Available after free registration</p>}
            </div>
          ))}
        </div>
        {!userId && (
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-primary p-6 text-primary-foreground">
            <div><h3 className="text-xl font-semibold">Create your free broker account.</h3><p className="mt-2 text-sm text-primary-foreground/75">No payment details. Paid listing capacity remains a separate choice.</p></div>
            <Button asChild size="lg" className="bg-brand text-brand-foreground hover:bg-brand/90"><Link to="/auth" search={{ mode: 'signup', account: 'broker', country: form.country, redirect: '/explee', source: 'explee' }}>Join for free<ArrowRight className="size-4" /></Link></Button>
          </div>
        )}
      </section>

      <section className="border-t border-border bg-secondary/35">
        <div className="mx-auto max-w-6xl px-5 py-12">
          <p className="text-sm font-medium text-brand">Broker subscriptions</p>
          <h2 className="mt-3 text-3xl font-medium tracking-tight">Choose the capacity your brokerage needs.</h2>
          <p className="mt-3 max-w-3xl text-muted-foreground">Monthly subscriptions renew monthly. Only published active listings use slots; drafts and inactive listings do not. No sales call required.</p>
          <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {BROKER_SUBSCRIPTION_OFFERS.map((offer) => <ExpleeOfferCard key={offer.code} offer={offer} countryCode={form.country} busy={checkoutBusy === offer.code} onSelect={() => beginCheckout(offer.code)} cta={planCta(offer, 'new')} />)}
          </div>
          {error && <p role="alert" className="mt-6 rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</p>}
        </div>
      </section>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-2"><span className="text-sm font-medium leading-none">{label}</span>{children}</label>;
}
