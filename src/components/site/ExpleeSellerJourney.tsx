import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { ArrowRight, Check, ExternalLink, FileCheck2, LockKeyhole, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { ENABLED_COUNTRIES, formatListingPrice } from '@/lib/geo';
import { INDUSTRIES } from '@/lib/plans';
import { formatPayable, offerPriceInCountry, PRIVATE_SELLER_OFFER } from '@/lib/commerce-catalogue';
import { localPriceEstimate } from '@/lib/display-fx';
import { useAudRates } from '@/components/site/AudRates';
import {
  centsToMajorUnits,
  generatedPrivateListingSchema,
  majorUnitsToCents,
  privateListingInputSchema,
  privateSellerIdentificationSchema,
  type GeneratedPrivateListing,
  type PrivateListingInput,
  type PrivateSellerIdentification,
  type ExpleeSessionView,
} from '@/lib/explee';
import {
  approveExpleePrivateListing,
  generateExpleePrivateListing,
  saveExpleePrivateListingPreview,
  saveExpleeSellerIdentification,
} from '@/lib/explee.functions';
import { publishApprovedExpleeListing, startExpleeCheckout } from '@/lib/explee-commerce.functions';
import { ListingCard } from './ListingCard';
import { ExpleeOfferCard } from './ExpleeOfferCard';

function nullableNumber(value: string): number | null {
  if (value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function generatedCopy(value: GeneratedPrivateListing): GeneratedPrivateListing {
  return generatedPrivateListingSchema.parse(value);
}

export function ExpleeSellerJourney({ session, userId }: { session: ExpleeSessionView; userId: string | null }) {
  const rates = useAudRates();
  const savedIdentification = session.payload.privateSeller?.identification;
  const savedInput = session.payload.privateSeller?.listingInput;
  const savedGenerated = session.payload.privateSeller?.generatedListing;
  const [step, setStep] = useState<'identify' | 'prepare' | 'published'>(session.status === 'completed' ? 'published' : savedInput ? 'prepare' : 'identify');
  const [identification, setIdentification] = useState<PrivateSellerIdentification>({
    businessName: savedInput?.businessName ?? savedIdentification?.businessName ?? '',
    ownerName: savedInput?.ownerName ?? savedIdentification?.ownerName ?? '',
    email: savedInput?.email ?? savedIdentification?.email ?? '',
    country: savedInput?.country ?? savedIdentification?.country ?? session.country,
    locationCity: savedInput?.locationCity ?? savedIdentification?.locationCity ?? '',
    locationState: savedInput?.locationState ?? savedIdentification?.locationState ?? '',
  });
  const [input, setInput] = useState<PrivateListingInput>(savedInput ?? {
    ...identification,
    industry: 'Miscellaneous',
    description: '',
    askingPriceCents: null,
    revenueCents: null,
    ebitdaCents: null,
    employees: null,
    establishedYear: null,
    isConfidential: false,
  });
  const [generated, setGenerated] = useState<GeneratedPrivateListing | null>(savedGenerated ?? null);
  const [approvedAt, setApprovedAt] = useState<string | null>(session.payload.privateSeller?.vendorApprovedAt ?? null);
  const [authority, setAuthority] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [publishedSlug, setPublishedSlug] = useState<string | null>(null);
  const [standardCredits, setStandardCredits] = useState<number | null>(null);
  const started = useRef(false);
  const nav = useNavigate();
  const saveIdentification = useServerFn(saveExpleeSellerIdentification);
  const generate = useServerFn(generateExpleePrivateListing);
  const savePreview = useServerFn(saveExpleePrivateListingPreview);
  const approve = useServerFn(approveExpleePrivateListing);
  const checkout = useServerFn(startExpleeCheckout);
  const publish = useServerFn(publishApprovedExpleeListing);

  useEffect(() => {
    if (!userId || !session.hasAccount) return;
    void supabase.from('ad_credits').select('standard_remaining, private_remaining').eq('user_id', userId).maybeSingle()
      .then(({ data }) => setStandardCredits((data?.standard_remaining ?? 0) + (data?.private_remaining ?? 0)));
  }, [userId, session.hasAccount, step]);

  useEffect(() => {
    if (approvedAt) window.__lovableEvents?.track?.('project.pricing_viewed', { customer_type: 'private_seller', source: 'explee' });
  }, [approvedAt]);

  function identificationStarted() {
    if (started.current) return;
    started.current = true;
    window.__lovableEvents?.track?.('project.business_identification_started', { customer_type: 'private_seller', source: 'explee' });
  }

  async function submitIdentification(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const parsed = privateSellerIdentificationSchema.parse(identification);
      await saveIdentification({ data: parsed });
      setInput((current) => ({ ...current, ...parsed }));
      setStep('prepare');
      window.__lovableEvents?.track?.('project.business_identification_completed', { customer_type: 'private_seller', source: 'explee', country: parsed.country });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Check your details and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function prepareListing() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const parsed = privateListingInputSchema.parse(input);
      const result = await generate({ data: parsed });
      if (result.status === 'error') {
        setError(result.message);
        return;
      }
      setGenerated(generatedCopy(result.preview));
      setApprovedAt(null);
      setAuthority(false);
      window.__lovableEvents?.track?.('project.private_listing_generated', { source: 'explee', country: parsed.country, confidential: parsed.isConfidential });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The draft could not be prepared. Your information is saved.');
    } finally {
      setBusy(false);
    }
  }

  async function saveChanges() {
    if (!generated) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const parsedInput = privateListingInputSchema.parse(input);
      const parsedGenerated = generatedPrivateListingSchema.parse(generated);
      const result = await savePreview({ data: { listingInput: parsedInput, generatedListing: parsedGenerated } });
      setGenerated(generatedCopy(result.preview));
      setApprovedAt(null);
      setAuthority(false);
      setNotice('Preview changes saved. Review and approve the latest version before publication.');
      window.__lovableEvents?.track?.('project.private_listing_previewed', { source: 'explee', country: parsedInput.country });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Review the highlighted information and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function approvePreview() {
    if (!generated || !authority) return;
    setBusy(true);
    setError(null);
    try {
      const result = await approve({ data: {
        listingInput: privateListingInputSchema.parse(input),
        generatedListing: generatedPrivateListingSchema.parse(generated),
        authorityConfirmed: true,
      } });
      setApprovedAt(result.approvedAt);
      window.__lovableEvents?.track?.('project.listing_approved', { customer_type: 'private_seller', source: 'explee' });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The listing could not be approved.');
    } finally {
      setBusy(false);
    }
  }

  async function beginCheckout() {
    setError(null);
    if (!userId) {
      nav({ to: '/auth', search: { mode: 'signup', account: 'private_seller', country: input.country, redirect: '/explee', source: 'explee' } });
      return;
    }
    setCheckoutBusy(true);
    try {
      window.__lovableEvents?.track?.('project.checkout_started', { customer_type: 'private_seller', source: 'explee', product: PRIVATE_SELLER_OFFER.code });
      const result = await checkout({ data: { customerType: 'private_seller', planCode: PRIVATE_SELLER_OFFER.code, countryCode: input.country } });
      window.location.href = result.url;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Checkout could not be started. No payment has been taken.');
      setCheckoutBusy(false);
    }
  }

  async function publishListing() {
    setBusy(true);
    setError(null);
    try {
      const result = await publish();
      setPublishedSlug(result.slug);
      setStep('published');
      window.__lovableEvents?.track?.('project.listing_published', { customer_type: 'private_seller', source: 'explee', country: input.country });
      window.__lovableEvents?.track?.('project.onboarding_completed', { customer_type: 'private_seller', source: 'explee' });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The listing could not be published.');
    } finally {
      setBusy(false);
    }
  }

  if (step === 'published') {
    return (
      <section className="mx-auto max-w-3xl px-5 py-16 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-brand/10 text-brand"><Check className="size-6" /></div>
        <h1 className="mt-6 text-4xl font-medium tracking-tight">Your listing is published.</h1>
        <p className="mt-4 leading-7 text-muted-foreground">Your approved advertisement is live and buyer enquiries will appear in your account. No buyer or transaction outcome is guaranteed.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {publishedSlug ? <Button asChild className="bg-brand text-brand-foreground hover:bg-brand/90"><Link to="/listings/$slug" params={{ slug: publishedSlug }}>View public listing<ExternalLink className="size-4" /></Link></Button> : <Button asChild className="bg-brand text-brand-foreground hover:bg-brand/90"><Link to="/dashboard">Open your dashboard<ArrowRight className="size-4" /></Link></Button>}
          <Button asChild variant="outline"><Link to="/dashboard">Manage enquiries</Link></Button>
        </div>
      </section>
    );
  }

  if (step === 'identify') {
    return (
      <section className="mx-auto max-w-3xl px-5 py-12">
        <p className="text-sm font-medium text-brand">Private seller journey</p>
        <h1 className="mt-3 text-3xl font-medium tracking-tight">Start with your business details.</h1>
        <p className="mt-3 text-muted-foreground">A$249 including GST for 180 days in Australia. One-time payment, no sale commission. Prepare and review your draft before creating an account.</p>
        <form onSubmit={submitIdentification} onFocusCapture={identificationStarted} className="mt-8 grid gap-5 rounded-lg border border-border bg-card p-6">
          <Field label="Business name"><Input required maxLength={160} value={identification.businessName} onChange={(e) => setIdentification({ ...identification, businessName: e.target.value })} /></Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Owner name"><Input required maxLength={120} value={identification.ownerName} onChange={(e) => setIdentification({ ...identification, ownerName: e.target.value })} /></Field>
            <Field label="Email"><Input required type="email" maxLength={255} value={identification.email} onChange={(e) => setIdentification({ ...identification, email: e.target.value })} /></Field>
            <Field label="Country"><select className="h-10 rounded-md border border-input bg-background px-3" value={identification.country} onChange={(e) => setIdentification({ ...identification, country: e.target.value })}>{ENABLED_COUNTRIES.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}</select></Field>
            <Field label="Business city or locality"><Input required maxLength={120} value={identification.locationCity} onChange={(e) => setIdentification({ ...identification, locationCity: e.target.value })} /></Field>
            <Field label="State, province or region"><Input maxLength={120} value={identification.locationState ?? ''} onChange={(e) => setIdentification({ ...identification, locationState: e.target.value })} /></Field>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button disabled={busy} className="bg-brand text-brand-foreground hover:bg-brand/90">{busy ? 'Saving…' : 'Prepare my listing'}<ArrowRight className="size-4" /></Button>
        </form>
      </section>
    );
  }

  return (
    <>
      <section className="mx-auto max-w-6xl px-5 py-12">
        <div className="max-w-3xl">
          <p className="text-sm font-medium text-brand">AI-assisted listing preparation</p>
          <h1 className="mt-3 text-3xl font-medium tracking-tight">Supply the facts. Review every word.</h1>
          <p className="mt-3 leading-7 text-muted-foreground">Financial figures and business facts stay separate from generated descriptive copy. Nothing is published from this preview.</p>
        </div>
        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_0.85fr]">
          <div className="grid gap-5 rounded-lg border border-border bg-card p-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Industry"><select className="h-10 rounded-md border border-input bg-background px-3" value={input.industry} onChange={(e) => setInput({ ...input, industry: e.target.value })}>{INDUSTRIES.map((industry) => <option key={industry}>{industry}</option>)}</select></Field>
              <Field label={`Asking price (${input.country}, optional)`}><Input type="number" min={0} step="0.01" value={centsToMajorUnits(input.askingPriceCents)} onChange={(e) => setInput({ ...input, askingPriceCents: majorUnitsToCents(e.target.value) })} /></Field>
              <Field label={`Annual revenue (${input.country}, optional)`}><Input type="number" min={0} step="0.01" value={centsToMajorUnits(input.revenueCents)} onChange={(e) => setInput({ ...input, revenueCents: majorUnitsToCents(e.target.value) })} /></Field>
              <Field label={`EBITDA (${input.country}, optional)`}><Input type="number" step="0.01" value={centsToMajorUnits(input.ebitdaCents)} onChange={(e) => setInput({ ...input, ebitdaCents: majorUnitsToCents(e.target.value) })} /></Field>
              <Field label="Employees (optional)"><Input type="number" min={0} value={input.employees ?? ''} onChange={(e) => setInput({ ...input, employees: nullableNumber(e.target.value) })} /></Field>
              <Field label="Year established (optional)"><Input type="number" min={1800} max={2100} value={input.establishedYear ?? ''} onChange={(e) => setInput({ ...input, establishedYear: nullableNumber(e.target.value) })} /></Field>
            </div>
            <p className="-mt-3 text-xs leading-5 text-muted-foreground">Enter whole major currency units, such as 250000. The preview preserves these values exactly.</p>
            <Field label="What should buyers know?"><Textarea rows={7} maxLength={8000} value={input.description} onChange={(e) => setInput({ ...input, description: e.target.value })} placeholder="Describe only facts you can substantiate: operations, products, customers, assets, trading history and reasons for sale." /></Field>
            <label className="flex items-start gap-3 rounded-md border border-border bg-muted/40 p-4 text-sm">
              <input type="checkbox" className="mt-1" checked={input.isConfidential} onChange={(e) => setInput({ ...input, isConfidential: e.target.checked })} />
              <span><span className="flex items-center gap-2 font-medium"><LockKeyhole className="size-4" />Confidential sale</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">The business name is withheld from the AI and private details use the existing approval workflow. Keep public copy free of identifying details.</span></span>
            </label>
            <Button type="button" disabled={busy} onClick={prepareListing} className="bg-brand text-brand-foreground hover:bg-brand/90"><Sparkles className="size-4" />{busy ? 'Preparing your draft…' : generated ? 'Regenerate from supplied facts' : 'Generate listing draft'}</Button>
          </div>

          <div className="lg:sticky lg:top-6">
            {generated ? (
              <ListingCard preview listing={{
                slug: null,
                title: generated.title,
                summary: generated.seoDescription,
                price_cents: input.askingPriceCents,
                revenue_cents: input.revenueCents,
                ebitda_cents: input.ebitdaCents,
                industry: input.industry,
                location_city: input.locationCity,
                location_state: input.locationState,
                country: input.country,
                is_confidential: input.isConfidential,
              }} />
            ) : (
              <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm leading-6 text-muted-foreground">Your real listing presentation will appear here. It will be clearly marked as an unpublished preview.</div>
            )}
          </div>
        </div>

        {generated && (
          <div className="mt-8 grid gap-5 rounded-lg border border-border bg-card p-6">
            <div><h2 className="text-2xl font-semibold">Edit the generated copy</h2><p className="mt-2 text-sm text-muted-foreground">Descriptive text is AI-generated from your supplied information. Financial and business facts remain separately supplied by you.</p></div>
            <Field label="Listing title"><Input maxLength={180} value={generated.title} onChange={(e) => setGenerated({ ...generated, title: e.target.value })} /></Field>
            <Field label="Business description"><Textarea rows={8} maxLength={8000} value={generated.description} onChange={(e) => setGenerated({ ...generated, description: e.target.value })} /></Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="SEO title"><Input maxLength={65} value={generated.seoTitle} onChange={(e) => setGenerated({ ...generated, seoTitle: e.target.value })} /></Field>
              <Field label="Search keywords"><Input value={generated.searchKeywords.join(', ')} onChange={(e) => setGenerated({ ...generated, searchKeywords: e.target.value.split(',').map((item) => item.trim()).filter(Boolean).slice(0, 12) })} /></Field>
            </div>
            <Field label="SEO description"><Textarea rows={3} maxLength={160} value={generated.seoDescription} onChange={(e) => setGenerated({ ...generated, seoDescription: e.target.value })} /></Field>
            <Field label="Business highlights"><Textarea rows={4} value={generated.highlights.join('\n')} onChange={(e) => setGenerated({ ...generated, highlights: e.target.value.split('\n').map((item) => item.trim()).filter(Boolean).slice(0, 6) })} /></Field>
            {generated.completenessChecks.length > 0 && <div className="rounded-md bg-muted/50 p-4"><h3 className="text-sm font-semibold">Review before publication</h3><ul className="mt-2 list-disc pl-5 text-sm leading-6 text-muted-foreground">{generated.completenessChecks.map((item) => <li key={item}>{item}</li>)}</ul></div>}
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="outline" disabled={busy} onClick={saveChanges}>Save preview changes</Button>
              {!approvedAt && <Button type="button" disabled={busy || !authority} onClick={approvePreview} className="bg-brand text-brand-foreground hover:bg-brand/90"><FileCheck2 className="size-4" />Approve this preview</Button>}
            </div>
            {!approvedAt && <label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" className="mt-1" checked={authority} onChange={(e) => setAuthority(e.target.checked)} /><span>I confirm I am authorised to advertise this business and have reviewed the supplied facts and generated copy. I understand this preview is not published.</span></label>}
            {approvedAt && <p className="flex items-center gap-2 rounded-md border border-brand/30 bg-brand/5 p-4 text-sm"><Check className="size-4 text-brand" />Preview approved. No listing is published until account and listing-capacity checks succeed.</p>}
          </div>
        )}
        {notice && <p className="mt-5 rounded-md border border-border bg-card p-4 text-sm">{notice}</p>}
        {error && <p role="alert" className="mt-5 rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</p>}
      </section>

      {approvedAt && (
        <section className="border-t border-border bg-secondary/35">
          <div className="mx-auto max-w-6xl px-5 py-12">
            <p className="text-sm font-medium text-brand">Private Business Listing</p>
            <h2 className="mt-3 text-3xl font-medium tracking-tight">Publish the advertisement you approved.</h2>
            <p className="mt-3 max-w-3xl leading-7 text-muted-foreground">{(() => { const aud = offerPriceInCountry(PRIVATE_SELLER_OFFER, input.country).includingTax; const local = localPriceEstimate(aud, input.country, rates); return local ? `≈ ${local.local}. Exact ${formatPayable(aud)} AUD, no GST. Stripe confirms the final amount at checkout.` : `${formatPayable(aud)} ${input.country === 'AU' ? 'including GST' : 'AUD, with no GST'}`; })()} for one advertisement for 180 days. No recurring payment or sale commission. This is marketplace advertising, not a full-service brokerage engagement.</p>
            <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
              <ExpleeOfferCard offer={PRIVATE_SELLER_OFFER} countryCode={input.country} busy={checkoutBusy} onSelect={beginCheckout} cta={userId ? 'Continue to secure checkout' : 'Create account and continue'} />
              <div className="rounded-lg border border-border bg-card p-6">
                <h3 className="text-xl font-semibold">Account and fulfilment</h3>
                {!userId ? <>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">Create your seller account to associate the approved draft with your purchase. Registration itself does not require payment details.</p>
                  <Button asChild className="mt-5 bg-brand text-brand-foreground hover:bg-brand/90"><Link to="/auth" search={{ mode: 'signup', account: 'private_seller', country: input.country, redirect: '/explee', source: 'explee' }}>Create seller account<ArrowRight className="size-4" /></Link></Button>
                </> : !session.hasAccount ? <p className="mt-3 text-sm text-muted-foreground">Linking your approved draft to your account…</p> : <>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">Your approved draft is linked to this account. Publishing consumes one existing standard listing credit and is idempotent if you retry.</p>
                  <p className="mt-4 text-sm">Available standard credits: <strong>{standardCredits ?? 'Checking…'}</strong></p>
                  <Button type="button" disabled={busy || !standardCredits} onClick={publishListing} className="mt-5 bg-brand text-brand-foreground hover:bg-brand/90">{busy ? 'Publishing…' : 'Publish with available credit'}<ArrowRight className="size-4" /></Button>
                  {!standardCredits && <p className="mt-3 text-xs leading-5 text-muted-foreground">A verified single-listing purchase is required before publication. A browser return by itself never grants credit.</p>}
                </>}
              </div>
            </div>
          </div>
        </section>
      )}
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-2"><span className="text-sm font-medium leading-none">{label}</span>{children}</label>;
}
