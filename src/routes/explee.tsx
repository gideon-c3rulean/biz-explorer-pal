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
    const title = 'Your next business opportunity — Utopia.Broker Explee';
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
  const [stage, setStage] = useState<'choose' | 'journey'>('choose');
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

  async function choose(customerType: ExpleeCustomerType) {
    setBusy(true);
    setError(null);
    try {
      if (!session) await start({ data: { country: 'AU' } });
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
        {stage === 'choose' && (
          <section className="mx-auto max-w-5xl px-5 py-5 md:py-14">
            <p className="text-sm font-medium text-brand">Choose your journey</p>
            <h1 className="mt-2 text-2xl font-medium md:text-4xl">Your next business opportunity starts here.</h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground md:text-base">One platform to grow your brokerage or put your business in front of buyers. Get started online, choose the service you need and manage everything in one place.</p>
            <div className="mt-5 grid gap-3 md:grid-cols-2 md:gap-5">
              <Button variant="outline" disabled={busy} onClick={() => choose('broker')} className="h-auto w-full flex-col items-start whitespace-normal rounded-lg border border-border bg-card p-4 text-left hover:border-brand md:p-7">
                <Building2 className="hidden size-7 text-brand md:block" />
                <h2 className="text-xl font-semibold md:mt-5 md:text-2xl">I’m a business broker</h2>
                <p className="mt-3 hidden leading-7 text-muted-foreground md:block">Build your brokerage profile, publish business listings, manage buyer enquiries and grow your business with one integrated platform.</p>
                <p className="mt-2 text-xs text-muted-foreground md:mt-4 md:text-sm">Free account · Plans from A$99/month + GST</p><span className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-brand md:mt-6">Grow my brokerage<ArrowRight className="size-4" /></span>
              </Button>
              <Button variant="outline" disabled={busy} onClick={() => choose('private_seller')} className="h-auto w-full flex-col items-start whitespace-normal rounded-lg border border-border bg-card p-4 text-left hover:border-brand md:p-7">
                <Store className="hidden size-7 text-brand md:block" />
                <h2 className="text-xl font-semibold md:mt-5 md:text-2xl">I’m selling a business</h2>
                <p className="mt-3 hidden leading-7 text-muted-foreground md:block">Advertise your business directly to buyers, prepare your listing and manage enquiries without paying a sale commission.</p>
                <p className="mt-2 text-xs text-muted-foreground md:mt-4 md:text-sm">A$249 including GST · 180 days · One-time payment</p><span className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-brand md:mt-6">Advertise my business<ArrowRight className="size-4" /></span>
              </Button>
            </div>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">{["Transparent pricing", "Secure checkout", "No sales calls required", "No sale commission for private listings", "Manage everything online"].map(text => <p key={text} className="flex items-center gap-2 text-sm"><Check className="size-4 text-brand" />{text}</p>)}</div><p className="mt-6 flex items-start gap-2 text-sm leading-6 text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0" />You can go back and correct this choice. Neither option creates a paid subscription or publishes anything automatically.</p>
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
