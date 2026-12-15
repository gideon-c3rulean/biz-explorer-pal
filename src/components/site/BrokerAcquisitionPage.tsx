import { Link } from '@tanstack/react-router';
import { ArrowRight, Check, Globe, MessagesSquare, Files, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { BrokerGrowthCalculator } from './BrokerGrowthCalculator';
import { ListingCard } from './ListingCard';
import { ApprovedLogos, ApprovedTestimonials } from './TrustSections';
import { ENABLED_COUNTRIES, countryNameWithArticle, countrySlug, type Country } from '@/lib/geo';
import { BROKER_MARKET_GUIDANCE } from '@/lib/broker-growth';
import productImage from '@/assets/broker-product-demo.png.asset.json';

type Listing = React.ComponentProps<typeof ListingCard>['listing'];
type Props = { market?: Country; listings?: Listing[]; examples?: Listing[] };

const benefits = [
  { icon: Globe, title: 'A wider window for every listing', text: 'Build your firm’s presence and make public listings discoverable by country, industry and asking price.' },
  { icon: MessagesSquare, title: 'Buyer conversations, in one place', text: 'Manage incoming enquiries alongside your listings. Keep the next step connected to the opportunity.' },
  { icon: Users, title: 'Your buyer book, working harder', text: 'Bring your buyer spreadsheet and compare acquisition criteria with your sellers’ listings.' },
  { icon: Files, title: 'Less time preparing the same deal', text: 'Prepare branded teasers, financial workbooks and information memorandums. Review before sharing.' },
];

const faqs = [
  ['Is joining really free?', 'Yes. Create an account and set up your broker profile without payment details. Listing publication, paid allowances and promotional products are separate; see the pricing page.'],
  ['Can I bring my existing listings?', 'Yes. Upload CSV or Excel, match columns and review validation results. Creating imported drafts uses existing standard listing credits. Duplicate entries are excluded and drafts are not public until activated.'],
  ['Will you guarantee enquiries or completed deals?', 'No. Listing tools and buyer matching support your workflow. They do not guarantee buyer interest, a sale or revenue.'],
  ['What happens to confidential information?', 'Confidential listings are excluded from public collection pages. Deal documents use authorized-party access. Review disclosure permissions and all prepared financial material before sharing.'],
  ['Can my firm use its own branding?', 'Yes. Set up your firm identity and logo for branded documents and a published firm page.'],
  ['How do paid plans work?', 'Broker plans renew monthly with the listing and boosted allowances shown on the pricing page. One-off products are separate. Published cancellation terms and local tax amounts are shown there.'],
  ['How does broker verification work?', 'Identity verification requires administrator review of a LinkedIn company page. It is not an endorsement of a transaction.'],
];

const trust = [
  { title: 'Your data', body: 'Payments handled by Stripe; we never store card details. We don’t sell personal data. Export or delete your data on request. Deal documents are drafts you review before sharing.' },
  { title: 'Cancel anytime', body: 'Monthly plans, cancel anytime. A free account needs no payment details. A cancelled subscription continues until the end of the paid month.' },
  { title: 'Honest about where we are', body: 'We’re new. Founding brokers shape the roadmap and get direct access to the team by email.' },
];

export function BrokerAcquisitionPage({ market, listings = [], examples = [] }: Props) {
  const guidance = market ? BROKER_MARKET_GUIDANCE[market.code] : undefined;
  const signup = { mode: 'signup' as const, account: 'broker' as const, redirect: '/onboarding', ...(market ? { country: market.code } : {}) };
  const showExamples = examples.length > 0;
  function cta(placement: string, destination = 'signup') {
    window.__lovableEvents?.track?.('project.broker_cta_clicked', { placement, destination });
  }
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main>
        <section className="border-b border-border">
          <div className="mx-auto max-w-6xl px-5 pt-12 pb-10 md:pt-16 md:pb-12">
            <p className="text-sm text-muted-foreground mb-5">The workspace for business brokers{market ? ` in ${countryNameWithArticle(market)}` : ''}</p>
            <h1 className="text-4xl md:text-6xl font-medium max-w-4xl leading-tight">Run your listings, buyers and deal packs from one place.</h1>
            <p className="mt-6 max-w-2xl text-base md:text-lg text-muted-foreground leading-7">Upload financials, get an AI-drafted valuation, teaser and information memorandum, and match your buyer book to your listings. Try the interactive demo with no sign-up, or create a free broker account.</p>
            <div className="flex flex-wrap gap-3 mt-7">
              <Button asChild size="lg" className="bg-brand text-brand-foreground hover:bg-brand/90">
                <Link to="/demo" onClick={() => cta('hero', 'demo')}>Try the interactive demo<ArrowRight className="size-4" /></Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/valuation" onClick={() => cta('hero', 'valuation')}>Value a business</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/auth" search={signup} onClick={() => cta('hero')}>Join for free</Link>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-4">Free account and broker profile · No payment details · Paid listing products are separate</p>
          </div>
        </section>
        <section className="border-b border-border bg-secondary/40">
          <div className="max-w-6xl mx-auto px-5 py-5 flex flex-wrap gap-x-8 gap-y-3 text-sm">
            {['Your firm. Your branding.', 'Private drafts before publication', 'Buyer book matching', 'Review every deal pack'].map((text) => (
              <span key={text} className="flex items-center gap-2"><Check className="size-4 text-muted-foreground" />{text}</span>
            ))}
          </div>
        </section>
        <section className="border-b border-border">
          <div className="max-w-6xl mx-auto px-5 py-10 grid gap-5 md:grid-cols-3">
            {trust.map((item) => (
              <div key={item.title} className="border border-border p-5">
                <h2 className="font-medium">{item.title}</h2>
                <p className="mt-2 text-sm leading-7 text-muted-foreground">{item.body}</p>
              </div>
            ))}
          </div>
        </section>
        <ApprovedTestimonials />
        <ApprovedLogos />
        <section className="max-w-6xl mx-auto px-5 py-16">
          <div className="grid md:grid-cols-2 gap-10">
            <h2 className="text-3xl font-medium">You should be talking to buyers.<br /><span className="text-muted-foreground">Not juggling another spreadsheet.</span></h2>
            <div className="text-muted-foreground leading-7">
              <p>Listings in one place. Buyer criteria in another. The same information rewritten for every enquiry.</p>
              <p className="mt-4">Bring your portfolio, buyer book and deal preparation together—without losing your firm’s identity.</p>
              {guidance && <><h3 className="text-foreground font-medium mt-6">{guidance.focus}</h3><p className="mt-2">{guidance.detail}</p></>}
            </div>
          </div>
        </section>
        <section className="border-y border-border">
          <div className="max-w-6xl mx-auto px-5 py-16">
            <p className="text-sm text-muted-foreground">From opportunity to conversation</p>
            <h2 className="text-3xl font-medium mt-3">A stronger home for your brokerage.</h2>
            <div className="grid md:grid-cols-2 gap-x-14 gap-y-10 mt-10">
              {benefits.map((item) => (
                <div key={item.title} className="flex gap-4">
                  <item.icon className="size-5 text-muted-foreground shrink-0 mt-1" />
                  <div>
                    <h3 className="text-lg font-medium">{item.title}</h3>
                    <p className="text-sm text-muted-foreground leading-7 mt-2">{item.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="max-w-6xl mx-auto px-5 py-16">
          <div className="flex flex-wrap justify-between items-end gap-5">
            <div>
              <p className="text-sm text-muted-foreground">The product, not a promise</p>
              <h2 className="text-3xl font-medium mt-3">See a deal take shape.</h2>
            </div>
            <Button asChild variant="outline"><Link to="/demo" onClick={() => cta('product', 'demo')}>Open interactive demo<ArrowRight className="size-4" /></Link></Button>
          </div>
          <figure className="mt-8">
            <img src={productImage.url} alt="Actual Utopia.Broker demo showing financial inputs and the deal preparation workspace" loading="lazy" width={1440} height={1000} className="w-full border border-border" />
            <figcaption className="text-xs text-muted-foreground mt-3">Actual product screen · The demo uses fictional sample businesses and buyer mandates.</figcaption>
          </figure>
        </section>
        <BrokerGrowthCalculator />
        <section className="max-w-6xl mx-auto px-5 py-16">
          <div className="flex flex-wrap justify-between gap-5 items-end">
            <div>
              <p className="text-sm text-muted-foreground">Inspect the marketplace</p>
              <h2 className="text-3xl font-medium mt-3">See how opportunities are presented.</h2>
            </div>
            {listings.length > 0 && (
              <Button variant="outline" asChild>
                <Link to="/listings" search={market ? { country: market.code } : {}}>Browse opportunities<ArrowRight className="size-4" /></Link>
              </Button>
            )}
          </div>
          {showExamples ? (
            <>
              <p className="text-sm text-muted-foreground mt-4">These are fictional example listings that show how your listings will look. Real listings appear here as brokers publish them.</p>
              <div className="grid md:grid-cols-3 gap-5 mt-8">{examples.map((listing) => <ListingCard key={listing.slug ?? listing.title} listing={{ ...listing, is_demo: true }} />)}</div>
            </>
          ) : listings.length > 0 ? (
            <>
              <p className="text-sm text-muted-foreground mt-4">Listings published by brokers{market ? ` in ${countryNameWithArticle(market)}` : ''}.</p>
              <div className="grid md:grid-cols-3 gap-5 mt-8">{listings.slice(0, 3).map((listing) => <ListingCard key={listing.slug ?? listing.title} listing={listing} />)}</div>
            </>
          ) : (
            <div className="mt-8 border border-dashed border-border p-8">
              <p className="text-sm leading-7 text-muted-foreground">Real listings appear here as brokers publish them.</p>
              <Button asChild variant="outline" className="mt-4"><Link to="/demo" onClick={() => cta('examples', 'demo')}>Open interactive demo<ArrowRight className="size-4" /></Link></Button>
            </div>
          )}
        </section>
        <section className="bg-primary text-primary-foreground">
          <div className="max-w-6xl mx-auto px-5 py-16 grid md:grid-cols-2 gap-10">
            <div>
              <p className="text-sm text-primary-foreground/70">Start with your brokerage, not your card.</p>
              <h2 className="text-3xl font-medium mt-3">Your free broker account.</h2>
              <p className="mt-4 text-primary-foreground/70 leading-7">Create your profile, establish your firm’s identity and explore the tools. Choose paid listing capacity when it fits your portfolio.</p>
              <Button asChild size="lg" className="mt-6 bg-brand text-brand-foreground hover:bg-brand/90">
                <Link to="/auth" search={signup} onClick={() => cta('free_offer')}>Join for free<ArrowRight className="size-4" /></Link>
              </Button>
            </div>
            <ul className="space-y-5 self-center">
              {['Branded broker profile', 'Listing and enquiry management workspace', 'Buyer criteria and matching tools', 'Optional paid listing and promotional capacity'].map((text) => (
                <li key={text} className="flex items-start gap-3"><Check className="size-5 shrink-0" />{text}</li>
              ))}
            </ul>
          </div>
        </section>
        <section className="max-w-6xl mx-auto px-5 py-16 grid md:grid-cols-2 gap-10">
          <div>
            <p className="text-sm text-muted-foreground">Room to grow</p>
            <h2 className="text-3xl font-medium mt-3">More portfolio. Clearer capacity.</h2>
          </div>
          <div>
            <p className="text-muted-foreground leading-7">Monthly broker subscriptions, one-off listings and boosted packs are separate products. Compare the exact allowances, currency and taxes before choosing.</p>
            <Button asChild variant="outline" className="mt-5">
              <Link to="/pricing" onClick={() => cta('pricing', 'pricing')}>Compare plans<ArrowRight className="size-4" /></Link>
            </Button>
          </div>
        </section>
        <section className="border-y border-border">
          <div className="max-w-3xl mx-auto px-5 py-16">
            <h2 className="text-3xl font-medium mb-8">Before you join.</h2>
            <Accordion type="single" collapsible>
              {faqs.map(([question, answer], index) => (
                <AccordionItem key={question} value={String(index)}>
                  <AccordionTrigger className="text-left">{question}</AccordionTrigger>
                  <AccordionContent className="text-muted-foreground leading-7">{answer}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </section>
        <section className="max-w-6xl mx-auto px-5 py-16">
          <h2 className="text-3xl font-medium">Make your next buyer conversation easier.</h2>
          <Button asChild size="lg" className="mt-6 bg-brand text-brand-foreground hover:bg-brand/90">
            <Link to="/auth" search={signup} onClick={() => cta('final')}>Join for free<ArrowRight className="size-4" /></Link>
          </Button>
          <div className="mt-12 border-t border-border pt-6">
            <p className="text-sm text-muted-foreground mb-4">For brokers across our browsable markets</p>
            <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
              {ENABLED_COUNTRIES.map((c) => (
                <Link key={c.code} to="/for-brokers/$country" params={{ country: countrySlug(c) }} className="hover:underline">{c.name}</Link>
              ))}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
