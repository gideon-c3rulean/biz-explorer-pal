import { useEffect, useRef, useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { ArrowRight, Building2, Check, CreditCard, Globe2, LockKeyhole, ShieldCheck, Store } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useAuth } from '@/hooks/use-auth';
import { type ExpleeCustomerType, type ExpleeSessionView } from '@/lib/explee';
import { getExpleeSession, linkExpleeAccount, selectExpleeCustomerType, startExpleeSession } from '@/lib/explee.functions';
import { ExpleeBrokerJourney } from '@/components/site/ExpleeBrokerJourney';
import { ExpleeSellerJourney } from '@/components/site/ExpleeSellerJourney';

 type Search = { checkout?: 'success' | 'cancelled'; session_id?: string };

export const Route = createFileRoute('/explee')({
  validateSearch: (search: Record<string, unknown>): Search => ({
    checkout: search.checkout === 'success' || search.checkout === 'cancelled' ? search.checkout : undefined,
    session_id: typeof search.session_id === 'string' ? search.session_id : undefined,
  }),
  head: () => {
    const title = 'Grow your brokerage or sell your business — Utopia.Broker Explee';
    const description = 'Choose the business broker or private seller journey. Prepare listings, reach buyers, manage opportunities and choose transparent existing products online.';
    const url = 'https://utopia.broker/explee';
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:type', content: 'website' },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: url },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
      ],
      links: [{ rel: 'canonical', href: url }],
    };
  },
  component: ExpleePage,
});

function ExpleePage() {
  const { checkout } = Route.useSearch();
  const { user, loading: authLoading } = useAuth();
  const [session, setSession] = useState<ExpleeSessionView | null>(null);
  const [stage, setStage] = useState<'welcome' | 'choose' | 'journey'>('welcome');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = useServerFn(startExpleeSession);
  const resume = useServerFn(getExpleeSession);
  const select = useServerFn(selectExpleeCustomerType);
  const linkAccount = useServerFn(linkExpleeAccount);
  const linking = useRef(false);

  useEffect(() => {
    window.__lovableEvents?.track?.('project.explee_page_view', { source: 'explee' });
    let active = true;
    void resume().then((saved) => {
      if (!active || !saved) return;
      setSession(saved);
      if (saved.customerType) setStage('journey');
    }).catch(() => {
      // A visitor can always start a fresh session without imported data.
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (authLoading || !user || !session?.customerType || session.hasAccount || linking.current) return;
    linking.current = true;
    void linkAccount({ data: { customerType: session.customerType } })
      .then(() => setSession((current) => current ? { ...current, hasAccount: true } : current))
      .catch((cause) => setError(cause instanceof Error ? cause.message : 'Your account could not be linked.'))
      .finally(() => { linking.current = false; });
  }, [authLoading, user, session?.customerType, session?.hasAccount]);

  async function getStarted() {
    setBusy(true);
    setError(null);
    try {
      const created = await start({ data: { country: 'AU' } });
      setSession(created);
      setStage('choose');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function choose(customerType: ExpleeCustomerType) {
    setBusy(true);
    setError(null);
    try {
      const updated = await select({ data: { customerType } });
      setSession(updated);
      setStage('journey');
      window.__lovableEvents?.track?.('project.customer_type_selected', { customer_type: customerType, source: 'explee' });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <Link to="/explee" className="font-mono text-sm font-semibold tracking-tight">Utopia.Broker</Link>
          <span className="flex items-center gap-2 text-xs text-muted-foreground"><LockKeyhole className="size-3.5" />Secure online onboarding</span>
        </div>
      </header>

      <main>
        {stage === 'welcome' && (
          <>
            <section className="border-b border-border bg-primary text-primary-foreground">
              <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
                <p className="font-mono text-sm text-primary-foreground/70">One platform. Two ways to move forward.</p>
                <h1 className="mt-6 max-w-4xl text-4xl font-medium leading-tight tracking-tight md:text-6xl">Grow your brokerage. Or get your business in front of buyers.</h1>
                <p className="mt-6 max-w-2xl text-base leading-7 text-primary-foreground/75 md:text-lg">Utopia.Broker gives business brokers and private sellers the tools to market businesses, reach buyers and manage opportunities online.</p>
                <Button size="lg" onClick={getStarted} disabled={busy} className="mt-8 bg-brand text-brand-foreground hover:bg-brand/90">{busy ? 'Starting…' : 'Get started'}<ArrowRight className="size-4" /></Button>
                <p className="mt-4 text-xs text-primary-foreground/65">No sales call required. Your progress is saved for seven days.</p>
              </div>
            </section>
            <section className="border-b border-border">
              <div className="mx-auto grid max-w-6xl gap-4 px-5 py-6 sm:grid-cols-2 lg:grid-cols-5">
                {[
                  { icon: Check, text: 'Transparent pricing' },
                  { icon: Building2, text: 'Online account management' },
                  { icon: Globe2, text: 'International marketplace' },
                  { icon: Store, text: 'No sales calls required' },
                  { icon: CreditCard, text: 'Secure online payments' },
                ].map((item) => <div key={item.text} className="flex items-center gap-2 text-sm"><item.icon className="size-4 shrink-0 text-brand" />{item.text}</div>)}
              </div>
            </section>
            <section className="mx-auto max-w-3xl px-5 py-14">
              <h2 className="text-2xl font-medium">Not sure which journey fits?</h2>
              <Accordion type="single" collapsible className="mt-5">
                <AccordionItem value="difference">
                  <AccordionTrigger className="text-left">Advertise independently or work with a business broker?</AccordionTrigger>
                  <AccordionContent className="leading-7 text-muted-foreground">A private listing lets an owner advertise directly and manage enquiries. A business broker provides professional services to their own clients and uses Utopia.Broker to manage a portfolio, buyer criteria and deal materials. Choosing private advertising does not engage a broker, and choosing a broker account does not make Utopia your broker.</AccordionContent>
                </AccordionItem>
              </Accordion>
            </section>
          </>
        )}

        {stage === 'choose' && (
          <section className="mx-auto max-w-5xl px-5 py-14">
            <p className="text-sm font-medium text-brand">Choose your journey</p>
            <h1 className="mt-3 text-3xl font-medium tracking-tight md:text-4xl">How are you looking to use Utopia.Broker?</h1>
            <p className="mt-3 text-muted-foreground">You can continue without an account. Your choice only selects the relevant product journey.</p>
            <div className="mt-8 grid gap-5 md:grid-cols-2">
              <button disabled={busy} onClick={() => choose('broker')} className="rounded-lg border border-border bg-card p-7 text-left transition hover:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                <Building2 className="size-7 text-brand" />
                <h2 className="mt-5 text-2xl font-semibold">I’m a business broker</h2>
                <p className="mt-3 leading-7 text-muted-foreground">Grow your brokerage, manage your portfolio, connect with buyers and prepare deals using one platform.</p>
                <span className="mt-6 inline-flex items-center gap-2 font-medium text-brand">Continue as a broker<ArrowRight className="size-4" /></span>
              </button>
              <button disabled={busy} onClick={() => choose('private_seller')} className="rounded-lg border border-border bg-card p-7 text-left transition hover:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                <Store className="size-7 text-brand" />
                <h2 className="mt-5 text-2xl font-semibold">I’m selling my business</h2>
                <p className="mt-3 leading-7 text-muted-foreground">Advertise your business, reach potential buyers and manage enquiries directly.</p>
                <span className="mt-6 inline-flex items-center gap-2 font-medium text-brand">Continue as a private seller<ArrowRight className="size-4" /></span>
              </button>
            </div>
            <p className="mt-6 flex items-start gap-2 text-sm leading-6 text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0" />You can go back and correct this choice. Neither option creates a paid subscription or publishes anything automatically.</p>
          </section>
        )}

        {stage === 'journey' && session && (
          <div className="mx-auto max-w-6xl px-5 pt-5">
            <Button variant="ghost" size="sm" onClick={() => setStage('choose')}>Change customer type</Button>
          </div>
        )}
        {stage === 'journey' && session?.customerType === 'broker' && <ExpleeBrokerJourney session={session} userId={user?.id ?? null} />}
        {stage === 'journey' && session?.customerType === 'private_seller' && <ExpleeSellerJourney session={session} userId={user?.id ?? null} />}

        {checkout === 'cancelled' && <div className="mx-auto max-w-5xl px-5 pb-8"><p className="rounded-md border border-border bg-card p-4 text-sm">Checkout was cancelled. Your onboarding progress is saved and no payment has been taken by this return.</p></div>}
        {checkout === 'success' && <div className="mx-auto max-w-5xl px-5 pb-8"><p className="rounded-md border border-brand/30 bg-brand/5 p-4 text-sm">Checkout returned successfully. Purchase fulfilment depends on the verified payment event; this return alone does not activate capacity.</p></div>}
        {error && <div className="mx-auto max-w-5xl px-5 pb-8"><p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</p></div>}
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} Utopia.Broker</span>
          <span>Advertising and software only · No guaranteed buyer or transaction outcome</span>
        </div>
      </footer>
    </div>
  );
}
