import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ArrowUpRight, Check, ChevronRight, Building2, Globe2, LoaderCircle, Sparkles, Send, LifeBuoy, Download } from 'lucide-react';
import { SiteHeader } from '@/components/site/SiteHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { acquisitionWorkspaceOptions } from '@/lib/acquisition-query';
import { registerAcquisition, qualifyBroker, generateBrokerProposal, conciergeChat, createBrokerSupportTicket } from '@/lib/acquisition.functions';
import { readAttribution, recommendBrokerPlan, type Qualification } from '@/lib/acquisition';
import { ENABLED_COUNTRIES } from '@/lib/geo';
import { INDUSTRIES, SUB_PLANS, formatMoney } from '@/lib/plans';
import { pageMeta } from '@/lib/seo';
import { supabase } from '@/integrations/supabase/client';
import { Progress } from '@/components/ui/progress';
import { useMarket } from '@/components/site/MarketSwitcher';
import { ActivationGuidance } from '@/components/site/ActivationGuidance';

export const Route = createFileRoute('/_authenticated/onboarding')({
  head: () => { const head = pageMeta({ title: 'Broker onboarding & concierge — Utopia.Broker', description: 'Set up your brokerage, get a catalogue-based plan recommendation and prepare your first listing with the Utopia.Broker concierge.', path: '/onboarding' }); return { ...head, meta: [...head.meta, { name: 'robots', content: 'noindex,nofollow' }] }; },
  loader: ({ context }) => context.queryClient.ensureQueryData(acquisitionWorkspaceOptions),
  component: Onboarding,
});

function Onboarding() {
  const { data } = useSuspenseQuery(acquisitionWorkspaceOptions);
  const cache = useQueryClient();
  const router = useRouter();
  const { choose } = useMarket();
  const register = useServerFn(registerAcquisition);
  const qualify = useServerFn(qualifyBroker);
  const proposal = useServerFn(generateBrokerProposal);
  const chat = useServerFn(conciergeChat);
  const support = useServerFn(createBrokerSupportTicket);
  const lead = data.lead;
  const [form, setForm] = useState<Qualification>({
    brokerage_name: lead?.brokerage_name || data.profile?.company_name || '', country: lead?.country || data.profile?.country || 'AU', broker_type: lead?.broker_type === 'agency' ? 'agency' : 'independent', agent_count: lead?.agent_count ?? 1, active_listings: lead?.active_listings ?? data.listingCount, new_listings_monthly: lead?.new_listings_monthly ?? 0, markets: lead?.markets ?? [], categories: lead?.categories ?? [], channels: lead?.channels ?? '', current_platforms: lead?.current_platforms ?? '', joining_reason: lead?.joining_reason ?? '', marketing_consent: lead?.marketing_consent ?? false,
  });
  const [step, setStep] = useState(lead?.brokerage_name ? 2 : 0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [message, setMessage] = useState('');
  const [showSupport, setShowSupport] = useState(false);
  const [supportText, setSupportText] = useState('');
  const refresh = async () => { await cache.invalidateQueries({ queryKey: acquisitionWorkspaceOptions.queryKey }); await router.invalidate(); };
  const checklist = [
    { label: 'Verify your email', done: data.emailVerified, to: '/account' as const },
    { label: 'Confirm brokerage details', done: !!lead?.brokerage_name, to: '/onboarding' as const },
    { label: 'Verify your firm on LinkedIn', done: data.verification?.status === 'approved', to: '/verification' as const },
    { label: 'Complete your broker profile', done: !!(data.profile?.full_name && data.profile?.bio), to: '/account' as const },
    { label: 'Add your firm logo', done: !!(data.brand?.logo_url || data.profile?.logo_url), to: '/branding' as const },
    { label: 'Add contact information', done: !!(data.profile?.phone || data.brand?.contact_email), to: '/account' as const },
    { label: 'Confirm country and coverage', done: !!lead?.markets.length, to: '/onboarding' as const },
    { label: 'Choose listing categories', done: !!lead?.categories.length, to: '/onboarding' as const },
    { label: 'Add or import your first listing', done: data.listingCount > 0, to: '/dashboard' as const },
    { label: 'Publish an eligible listing', done: data.publishedCount > 0, to: '/dashboard' as const },
  ];
  const completed = checklist.filter(s => s.done).length;
  const recommendation = lead ? recommendBrokerPlan(lead.active_listings, lead.new_listings_monthly) : null;
  const latest = data.proposals[0];
  const run = async (key: string, action: () => Promise<unknown>, success: string) => {
    setBusy(key); setError(''); setNotice('');
    try { await action(); setNotice(success); await refresh(); } catch (err) { setError(err instanceof Error ? err.message : 'Please try again.'); } finally { setBusy(null); }
  };
  async function saveDetails(e: React.FormEvent) {
    e.preventDefault();
    await run('details', async () => { await register({ data: readAttribution() }); await qualify({ data: form }); setStep(2); }, 'Brokerage details saved.');
  }
  async function send(e: React.FormEvent) {
    e.preventDefault(); if (!message.trim()) return;
    await run('chat', async () => { await chat({ data: { message } }); setMessage(''); }, '');
  }
  function downloadProposal() {
    if (!latest) return;
    const plan = SUB_PLANS.find(p => p.code === latest.plan_code);
    const text = `UTOPIA.BROKER — BROKER SUBSCRIPTION RECOMMENDATION\n\nPrepared for: ${lead?.brokerage_name ?? ''}\nPlan: ${plan?.name ?? latest.plan_code}\nCurrency: ${latest.currency}\nMonthly price before tax: ${formatMoney(latest.amount_minor, {currency: latest.currency, divisor: latest.currency === 'IDR' ? 1 : 100})}\nMonthly price including configured tax: ${formatMoney(latest.tax_inclusive_minor, {currency: latest.currency, divisor: latest.currency === 'IDR' ? 1 : 100})}\nActive listing slots: ${latest.standard_allowance}\nBoosted upgrades/month: ${latest.boosted_allowance}\nPricing basis: ${latest.price_basis === 'indicative_fx' ? 'Indicative AUD conversion; fixed market prices have not been approved' : 'Existing Australian catalogue'}\nNo annual price, discount or guaranteed outcome is offered. Review current checkout before purchasing.\nhttps://utopia.broker/pricing\n`;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'utopia-broker-recommendation.txt'; a.click(); URL.revokeObjectURL(url);
  }
  const toggle = (key: 'markets' | 'categories', value: string) => setForm(f => ({ ...f, [key]: f[key].includes(value) ? f[key].filter(x => x !== value) : [...f[key], value] }));
  const set = (key: 'brokerage_name' | 'channels' | 'current_platforms' | 'joining_reason') => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm(f => ({ ...f, [key]: e.target.value }));

  return <div className="min-h-screen bg-background">
    <SiteHeader />
    <main className="mx-auto max-w-7xl px-4 sm:px-6 pb-16">
      <header className="border-b border-border py-9 sm:py-12 flex flex-wrap justify-between gap-6 items-end">
        <div><p className="font-mono text-xs text-brand">BROKER WORKSPACE / GET STARTED</p><h1 className="mt-3 text-3xl sm:text-4xl font-medium">Your next deal starts here.</h1><p className="mt-3 text-sm text-muted-foreground">{lead?.brokerage_name || 'Your brokerage'} · {completed} of {checklist.length} steps complete</p></div>
        <Button asChild variant="outline"><Link to="/dashboard">Your dashboard <ArrowUpRight className="size-4" /></Link></Button>
      </header>
      <div className="grid lg:grid-cols-[240px_minmax(0,1fr)] gap-8 lg:gap-12 pt-8">
        <aside><div className="flex justify-between text-sm"><span>Setup progress</span><span className="font-mono">{Math.round(completed / checklist.length * 100)}%</span></div><Progress value={completed / checklist.length * 100} className="mt-3 h-1.5" aria-label="Setup progress" />
          <ol className="mt-5 space-y-1">{checklist.map((item, i) => <li key={item.label}><Link to={item.to} onClick={() => { if (item.to === '/onboarding') setStep(i === 1 ? 0 : 1); }} className="flex items-start gap-3 py-3 text-sm hover:text-brand"><span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center border rounded-full ${item.done ? 'border-brand bg-brand/10 text-brand' : 'border-border text-muted-foreground'}`}>{item.done ? <Check className="size-3" /> : <span className="text-[10px]">{i + 1}</span>}</span><span>{item.label}</span></Link></li>)}</ol>
          <Button asChild variant="ghost" className="mt-4 px-0"><Link to="/demo">Explore the demo <ArrowUpRight className="size-4" /></Link></Button>
        </aside>
        <div className="min-w-0">
          <ActivationGuidance next={data.nextAction} allowance={data.allowance} onPlans={() => choose(lead?.country || data.profile?.country || 'AU')}/>
          {error && <div role="alert" className="mb-5 border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}
          {notice && <p role="status" className="mb-5 flex gap-2 text-sm text-foreground"><Check className="size-4 text-brand" />{notice}</p>}
          <div className="flex gap-1 border-b border-border mb-7" role="tablist" aria-label="Broker setup">
            {['Brokerage', 'Coverage', 'Concierge'].map((name, i) => <Button key={name} variant="ghost" role="tab" aria-selected={step === i} onClick={() => setStep(i)} className={`rounded-none border-b-2 px-3 sm:px-5 ${step === i ? 'border-brand text-foreground' : 'border-transparent text-muted-foreground'}`}>{name}</Button>)}
          </div>
          {step < 2 && <form onSubmit={saveDetails} className="max-w-2xl">
            <div className="flex gap-3 items-center mb-6"><span className="flex size-10 items-center justify-center bg-brand/10 text-brand">{step === 0 ? <Building2 className="size-5" /> : <Globe2 className="size-5" />}</span><h2 className="text-xl">{step === 0 ? 'Tell us about your brokerage.' : 'Where do you do business?'}</h2></div>
            {step === 0 ? <div className="space-y-5">
              <div><Label htmlFor="brokerage-name">Brokerage name</Label><Input id="brokerage-name" required minLength={2} maxLength={200} value={form.brokerage_name} onChange={set('brokerage_name')} className="mt-2" /></div>
              <div className="grid sm:grid-cols-2 gap-5"><div><Label htmlFor="broker-country">Country of operation</Label><select id="broker-country" className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.country} onChange={e => setForm(f => ({ ...f, country: e.target.value }))}>{ENABLED_COUNTRIES.map(c => <option key={c.code} value={c.code}>{c.name} · {c.currency}</option>)}</select></div><div><Label htmlFor="broker-type">Brokerage type</Label><select id="broker-type" className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.broker_type} onChange={e => setForm(f => ({ ...f, broker_type: e.target.value === 'agency' ? 'agency' : 'independent' }))}><option value="independent">Independent broker</option><option value="agency">Agency</option></select></div></div>
              <div className="grid sm:grid-cols-3 gap-5">{([{ key: 'agent_count', label: 'Agents', min: 1 }, { key: 'active_listings', label: 'Active listings', min: 0 }, { key: 'new_listings_monthly', label: 'New listings / month', min: 0 }] as const).map(n => <div key={n.key}><Label htmlFor={n.key}>{n.label}</Label><Input id={n.key} type="number" min={n.min} max={100000} required value={form[n.key]} onChange={e => setForm(f => ({ ...f, [n.key]: Number(e.target.value) }))} className="mt-2" /></div>)}</div>
              <div><Label htmlFor="joining-reason">What would you like to achieve?</Label><Textarea id="joining-reason" required minLength={2} maxLength={2000} value={form.joining_reason} onChange={set('joining_reason')} className="mt-2" rows={3} /></div>
              <Button type="button" onClick={() => setStep(1)} className="mt-2">Continue <ChevronRight className="size-4" /></Button>
            </div> : <div className="space-y-7">
              <fieldset><legend className="text-sm font-medium mb-3">Geographical markets</legend><div className="grid sm:grid-cols-3 gap-3">{ENABLED_COUNTRIES.map(c => <label key={c.code} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.markets.includes(c.code)} onChange={() => toggle('markets', c.code)} className="accent-brand size-4" />{c.name}</label>)}</div></fieldset>
              <fieldset><legend className="text-sm font-medium mb-3">Listing categories</legend><div className="grid sm:grid-cols-2 gap-3">{INDUSTRIES.map(c => <label key={c} className="flex items-start gap-2 text-sm"><input type="checkbox" checked={form.categories.includes(c)} onChange={() => toggle('categories', c)} className="accent-brand size-4 mt-0.5 shrink-0" />{c}</label>)}</div></fieldset>
              <div><Label htmlFor="marketing-channels">Current marketing channels (optional)</Label><Input id="marketing-channels" value={form.channels} onChange={set('channels')} className="mt-2" /></div>
              <div><Label htmlFor="current-platforms">Current listing platforms (optional)</Label><Input id="current-platforms" value={form.current_platforms} onChange={set('current_platforms')} className="mt-2" /></div>
              <label className="flex gap-3 text-sm text-muted-foreground"><input type="checkbox" checked={form.marketing_consent} onChange={e => setForm(f => ({ ...f, marketing_consent: e.target.checked }))} className="accent-brand mt-0.5 size-4 shrink-0" />I agree to receive optional Utopia.Broker product and marketing updates. This is not required to join.</label>
              <div className="flex flex-wrap gap-3"><Button type="button" variant="outline" onClick={() => setStep(0)}>Back</Button><Button type="submit" disabled={!!busy}>{busy === 'details' ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}Save brokerage details</Button></div>
            </div>}
          </form>}
          {step === 2 && <div className="grid xl:grid-cols-[minmax(0,1fr)_280px] gap-7">
            <section className="min-w-0"><header className="flex gap-3 items-center"><span className="flex size-10 items-center justify-center bg-brand/10 text-brand"><Sparkles className="size-5" /></span><div><h2 className="text-xl">Broker concierge</h2><p className="text-xs text-muted-foreground mt-1">Your private conversation</p></div></header>
              <div className="flex flex-wrap gap-2 mt-5"><Button variant="outline" disabled={!!busy || !recommendation?.plan} onClick={() => void run('proposal', () => proposal(), 'Plan recommendation saved.')}>Save my recommendation</Button><Button asChild variant="outline"><Link to="/import-listings">Review listing spreadsheet</Link></Button><Button asChild variant="outline"><Link to="/buyer-book">Match my buyer book</Link></Button></div>
              <div className="mt-6 min-h-56 max-h-[480px] overflow-y-auto space-y-5 pr-2" aria-live="polite">{!data.messages.length && <p className="text-sm leading-6 text-muted-foreground">Welcome{lead?.brokerage_name ? `, ${lead.brokerage_name}` : ''}. What would help your brokerage most: preparing deals, matching buyers, or bringing your listings across?</p>}{data.messages.map(m => <article key={m.id} className={`border-l-2 pl-4 ${m.role === 'assistant' ? 'border-brand' : 'border-border'}`}><p className="text-xs font-mono text-muted-foreground mb-2">{m.role === 'assistant' ? 'UTOPIA CONCIERGE' : 'YOU'}</p><p className="text-sm whitespace-pre-wrap break-words leading-6">{m.content}</p></article>)}{busy === 'chat' && <p className="flex gap-2 items-center text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Preparing your response…</p>}</div>
              <form onSubmit={send} className="mt-5 border-t border-border pt-5"><Label htmlFor="concierge-message" className="sr-only">Message the concierge</Label><Textarea id="concierge-message" value={message} onChange={e => setMessage(e.target.value)} maxLength={3000} placeholder="Ask about your brokerage, plans or first listing…" rows={3} /><div className="mt-3 flex justify-between gap-3"><Button type="button" variant="ghost" onClick={() => setShowSupport(v => !v)} className="px-0 text-muted-foreground"><LifeBuoy className="size-4" />Request review</Button><Button type="submit" disabled={!!busy || !message.trim()}><Send className="size-4" />Send</Button></div></form>
              {showSupport && <form onSubmit={e => { e.preventDefault(); void run('support', async () => { await support({ data: { subject: 'Broker onboarding review', context: supportText } }); setSupportText(''); setShowSupport(false); }, 'Review request saved. Your case is open; no email has been sent.'); }} className="mt-4 border-t border-border pt-4"><Label htmlFor="support-context">What needs a review?</Label><Textarea id="support-context" required minLength={5} maxLength={6000} value={supportText} onChange={e => setSupportText(e.target.value)} className="mt-2" /><Button type="submit" disabled={!!busy} className="mt-3">Submit review request</Button></form>}
              {data.tickets.length > 0 && <div className="mt-6 border-t border-border pt-4"><h3 className="text-sm font-medium">Your review requests</h3>{data.tickets.map(t => <p key={t.id} className="mt-2 text-xs text-muted-foreground">{t.subject} · {t.status.replace('_', ' ')} · {t.id.slice(0, 8)}</p>)}</div>}
            </section>
            <aside className="border-t xl:border-t-0 xl:border-l border-border pt-6 xl:pt-0 xl:pl-6"><p className="text-xs font-mono text-muted-foreground">YOUR NEXT STEP</p><h3 className="mt-3 text-lg">{recommendation?.plan ? `${recommendation.plan.name} fits your volume.` : recommendation?.needsReview ? 'Let’s review your volume.' : 'Complete your brokerage details.'}</h3>
              {recommendation?.plan && <p className="mt-3 text-sm text-muted-foreground leading-6">{recommendation.plan.standard} standard listings and {recommendation.plan.boosted} boosted upgrades per month.</p>}
              {latest && <div className="mt-5 border-y border-border py-4"><p className="text-2xl font-medium">{formatMoney(latest.tax_inclusive_minor, {currency: latest.currency, divisor: latest.currency === 'IDR' ? 1 : 100})}<span className="text-sm text-muted-foreground"> /mo</span></p><p className="mt-2 text-xs text-muted-foreground">{latest.currency} · includes configured tax</p>{latest.price_basis === 'indicative_fx' && <p className="mt-2 text-xs text-muted-foreground leading-5">Indicative conversion. Fixed local pricing is not yet approved.</p>}<Button variant="ghost" onClick={downloadProposal} className="px-0 mt-2"><Download className="size-4" />Download recommendation</Button></div>}
              <div className="mt-5 flex flex-col gap-3"><Button variant="outline" disabled={!!busy || !recommendation?.plan} onClick={() => void run('proposal', () => proposal(), 'Plan recommendation saved.')}><Sparkles className="size-4" />Save recommendation</Button><Button asChild><Link to="/pricing" onClick={() => { if (lead) choose(lead.country); }}>Explore plans <ArrowUpRight className="size-4" /></Link></Button><Button asChild variant="ghost"><Link to="/import-listings">Import existing listings <ArrowUpRight className="size-4" /></Link></Button></div>
              {lead?.brokerage_name && <Button variant="ghost" className="mt-4 px-0 text-muted-foreground" disabled={!!busy} onClick={() => void run('organisation', async () => { const { error } = await supabase.rpc('create_own_brokerage', { p_name: lead.brokerage_name, p_country: lead.country }); if (error) throw new Error(error.message); }, 'Brokerage workspace created. Existing listing ownership is unchanged.')}><Building2 className="size-4" />Create brokerage workspace</Button>}
            </aside>
          </div>}
        </div>
      </div>
    </main>
  </div>;
}
