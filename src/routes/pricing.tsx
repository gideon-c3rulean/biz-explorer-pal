import { createFileRoute, Link } from "@tanstack/react-router";
import { AD_PACKS, SUB_PLANS, SINGLE_LISTING_CENTS } from "@/lib/plans";
import { formatListingPrice, priceInCountry, taxFor } from "@/lib/geo";
import { MarketSwitcher, useMarket } from "@/components/site/MarketSwitcher";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Check } from "lucide-react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { hreflangLinks, ogLocaleMeta } from "@/lib/i18n";

const SETUP_FEATURE = "Complimentary account setup & listing migration";

export const Route = createFileRoute("/pricing")({
  head: () => {
    const title = "Free broker accounts & paid listing plans — Utopia.Broker";
    const description = "Compare free broker accounts, monthly listing allowances, one-off listings and boosted packs. See local currency amounts and applicable tax before checkout.";
    const url = "https://utopia.broker/pricing";
    return {
      meta: [
        { title },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
        ...ogLocaleMeta(),
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
      ],
      links: [{ rel: "canonical", href: url }, ...hreflangLinks("/pricing")],
    };
  },
  component: PricingPage,
});

function PricingPage() {
  const { user } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const { code: countryCode, country } = useMarket();
  const tax = taxFor(countryCode);

  async function checkout(planCode: string) {
    setErr(null);
    if (!user) {
      window.location.href = `/auth?mode=signup&redirect=/pricing`;
      return;
    }
    setBusy(planCode);
    try {
      const { data, error } = await supabase.functions.invoke("stripe-checkout", {
        body: { plan_code: planCode, country_code: countryCode, success_url: `${window.location.origin}/dashboard?session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${window.location.origin}/pricing?cancelled=1` },
      });
      if (error) throw error;
      if (data?.url) window.location.href = data.url;
      else throw new Error("No checkout URL returned");
    } catch (e) {
      setErr((e as Error).message);
    } finally { setBusy(null); }
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <section className="bg-navy text-navy-foreground py-10">
        <div className="mx-auto max-w-5xl px-4 text-center">
          <h1 className="text-3xl md:text-4xl font-bold">Pricing</h1>
          <p className="mt-2 text-navy-foreground/80">
            Choose a single listing, an ad pack, or a monthly subscription for brokers. Prices shown in {country.currency}
            {tax.rate > 0 ? `, including ${tax.label} at checkout.` : "."}
          </p>
          <div className="mt-4 flex justify-center">
            <MarketSwitcher />
          </div>
        </div>
      </section>

      {err && <div className="mx-auto max-w-5xl px-4 mt-6 text-destructive">{err}</div>}

      <section className="mx-auto max-w-6xl px-4 py-10">
        <div className="border-y border-border py-8 mb-10 flex flex-wrap justify-between gap-6"><div><p className="text-sm text-muted-foreground">Start here</p><h2 className="text-2xl font-semibold mt-2">Free broker account</h2><p className="text-muted-foreground mt-3 max-w-2xl">Branded profile, directory presence and access to your listing, enquiry and buyer matching workspace. No payment details to register. Publishing listings and promotional capacity use paid products below.</p></div><Button asChild className="self-center bg-brand text-brand-foreground hover:bg-brand/90"><Link to="/auth" search={{mode:'signup',account:'broker',country:countryCode,redirect:'/onboarding'}} onClick={()=>window.__lovableEvents?.track?.('project.broker_cta_clicked',{placement:'pricing_free',destination:'signup'})}>Join for free</Link></Button></div>
        <h2 className="text-2xl font-bold mt-12 mb-4">Broker monthly subscriptions</h2>
        <p className="text-sm text-muted-foreground -mt-2 mb-4">
          Choose a monthly allowance for your portfolio. Each plan shows its total monthly price and exact standard and boosted capacity; not a single flat per-listing rate.
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {SUB_PLANS.map((p) => (
            <PlanCard
              key={p.code}
              title={p.name}
              priceEx={p.priceCents}
              countryCode={countryCode}
              recurring
              highlight={p.highlight}
              features={[
                `${p.standard} standard listings / month`,
                p.boosted ? `${p.boosted} boosted upgrades / month` : "Add Boost ad-hoc",
                "Cancel anytime",
                SETUP_FEATURE,
              ]}
              cta="Subscribe"
              busy={busy === p.code}
              onSelect={() => checkout(p.code)}
            />
          ))}
        </div>

        <h2 className="text-2xl font-bold mt-12 mb-4">Private sellers</h2>
        <div className="grid md:grid-cols-2 gap-5">
          <PlanCard
            title="Single listing"
            priceEx={SINGLE_LISTING_CENTS}
            countryCode={countryCode}
            features={["List one business for 90 days", "Buyer enquiry inbox", "Edit anytime", SETUP_FEATURE]}
            cta="List a business"
            busy={busy === "single-listing"}
            onSelect={() => checkout("single-listing")}
          />
          <div className="rounded-xl border border-border bg-card p-6">
            <h3 className="font-bold text-lg">Need more?</h3>
            <p className="text-sm text-muted-foreground mt-1">Buy a casual ad pack below or talk to us about a broker subscription.</p>
          </div>
        </div>

        <h2 className="text-2xl font-bold mt-12 mb-4">Casual & boosted ad packs</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {AD_PACKS.map((p) => (
            <PlanCard
              key={p.code}
              title={p.name}
              priceEx={p.priceCents}
              countryCode={countryCode}
              badge={p.type === "boosted" ? "Boosted" : undefined}
              features={[
                `${p.standard} standard listings`,
                p.boosted ? `${p.boosted} boosted upgrades` : "Add Boost separately",
                "12 months to use",
                SETUP_FEATURE,
              ]}
              cta="Buy pack"
              busy={busy === p.code}
              onSelect={() => checkout(p.code)}
            />
          ))}
        </div>

        <p className="mt-10 text-xs text-muted-foreground text-center">
          Prices shown in {country.currency} ({country.name}) and charged in that currency at checkout
          {tax.rate > 0 ? `, including ${tax.label}` : ""}. Non-AUD prices are converted at an indicative rate.
          Credits are valid for 12 months; broker subscriptions renew monthly and can be cancelled anytime.
        </p>
      </section>
      <SiteFooter />
    </div>
  );
}

function PlanCard(props: {
  title: string; priceEx: number; features: string[]; cta: string; busy: boolean;
  onSelect: () => void; recurring?: boolean; highlight?: boolean; badge?: string;
  countryCode: string;
}) {
  const tax = taxFor(props.countryCode);
  const exLocal = priceInCountry(props.priceEx, props.countryCode);
  const incLocal = Math.round(exLocal * (1 + tax.rate));
  const fmt = (amount: number) => formatListingPrice(amount, props.countryCode);
  return (
    <div className={`rounded-lg border bg-card p-5 flex flex-col ${props.highlight ? "border-brand ring-1 ring-brand" : "border-border"}`}>
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-lg">{props.title}</h3>
        {props.badge && <span className="text-xs font-semibold bg-brand/10 text-brand px-2 py-0.5 rounded-full">{props.badge}</span>}
      </div>
      <div className="mt-3">
        <div className="text-2xl font-bold">{fmt(incLocal)}<span className="text-sm font-normal text-muted-foreground">{props.recurring ? " /mo" : ""}</span></div>
        <div className="text-xs text-muted-foreground">
          {tax.rate > 0 ? `${fmt(exLocal)} ex ${tax.label}` : `${fmt(exLocal)} + local tax if applicable`}
        </div>
      </div>
      <ul className="mt-4 space-y-2 text-sm flex-1">
        {props.features.map((f) => (
          <li key={f} className="flex gap-2"><Check className="size-4 text-brand mt-0.5 shrink-0" /><span>{f}</span></li>
        ))}
      </ul>
      <Button disabled={props.busy} onClick={props.onSelect} className="mt-5 bg-brand hover:bg-brand/90 text-brand-foreground">
        {props.busy ? "Redirecting…" : props.cta}
      </Button>
    </div>
  );
}
