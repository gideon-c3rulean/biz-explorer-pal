import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { supabase } from "@/integrations/supabase/client";
import { INDUSTRIES } from "@/lib/plans";
import { hreflangLinks, ogLocaleMeta } from "@/lib/i18n";
import { ChevronDown, Calculator, TrendingUp, TrendingDown, Minus, Radar } from "lucide-react";

type Comps = Record<string, { count: number; median_price_cents: number | null; median_multiple: number | null }>;

export const Route = createFileRoute("/valuation")({
  head: () => {
    const title = "Free business valuation calculator — Utopia.Broker";
    const description = "Estimate what an Australian small business is worth using industry earnings multiples, adjusted for tenure, management independence and growth.";
    const url = "https://utopia.broker/valuation";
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
      links: [{ rel: "canonical", href: url }, ...hreflangLinks("/valuation")],
    };
  },
  component: ValuationPage,
});

// Indicative SDE/EBITDA multiple ranges for small Australian businesses.
const MULTIPLES: Record<string, [number, number]> = {
  "Food & Drink": [1.5, 2.5],
  "Health, Beauty & Fitness": [1.8, 2.8],
  "Retail": [1.6, 2.6],
  "Commercial Services": [2.2, 3.2],
  "Personal Services": [1.7, 2.7],
  "Cleaning & Maintenance": [1.8, 2.8],
  "Accommodation, Tourism & Leisure": [2.0, 3.0],
  "Miscellaneous": [1.7, 2.7],
};

const fmt = (n: number) =>
  new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 }).format(n);

function ValuationPage() {
  const [industry, setIndustry] = useState(INDUSTRIES[0]);
  const [profit, setProfit] = useState("");
  const [years, setYears] = useState("");
  const [independence, setIndependence] = useState(30); // 0 owner-dependent … 100 under management
  const [growth, setGrowth] = useState<"declining" | "stable" | "growing">("stable");
  const [comps, setComps] = useState<Comps | null>(null);

  // Live medians from real listings; silently absent until the RPC is deployed.
  useEffect(() => {
    supabase.rpc("get_market_comps").then(
      ({ data, error }) => {
        if (!error && data && typeof data === "object") setComps(data as unknown as Comps);
      },
      () => {},
    );
  }, []);

  const comp = comps?.[industry];
  const showComp = !!comp && comp.count >= 3;

  const result = useMemo(() => {
    const p = Number(profit.replace(/[^0-9.]/g, ""));
    if (!p || p <= 0) return null;
    const [baseLow, baseHigh] = MULTIPLES[industry] ?? [1.7, 2.7];
    let adj = 0;
    const yrs = Number(years);
    if (yrs >= 10) adj += 0.25;
    else if (yrs >= 5) adj += 0.1;
    adj += (independence / 100) * 0.4;
    adj += growth === "growing" ? 0.3 : growth === "declining" ? -0.4 : 0;
    const low = Math.max(0.5, baseLow + adj);
    const high = Math.max(low + 0.3, baseHigh + adj);
    const mid = (low + high) / 2;
    return { low: p * low, mid: p * mid, high: p * high, multLow: low, multHigh: high, multMid: mid };
  }, [industry, profit, years, independence, growth]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteHeader />

      <section className="bg-navy text-navy-foreground">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <span className="text-[11px] uppercase tracking-[0.18em] text-brand font-semibold">Free tool</span>
          <h1 className="text-3xl md:text-4xl font-semibold mt-2 flex items-center gap-3">
            <Calculator className="size-8 text-brand" /> Business valuation calculator
          </h1>
          <p className="mt-3 text-white/75 max-w-2xl text-[15px]">
            An instant, indicative price range built on earnings multiples used in the Australian small-business market —
            adjusted for tenure, owner-dependence and growth.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-10 w-full flex-1 grid lg:grid-cols-[1fr_1fr] gap-8">
        {/* Inputs */}
        <div className="rounded-2xl border border-border bg-card p-6 space-y-5">
          <div>
            <label className="text-sm font-semibold" htmlFor="v-industry">Industry</label>
            <div className="relative mt-1.5">
              <select id="v-industry" value={industry} onChange={(e) => setIndustry(e.target.value)}
                className="w-full h-11 rounded-lg border border-input bg-white px-3 pr-9 appearance-none outline-none focus:ring-2 focus:ring-brand">
                {INDUSTRIES.map((i) => <option key={i}>{i}</option>)}
              </select>
              <ChevronDown className="size-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <div>
            <label className="text-sm font-semibold" htmlFor="v-profit">Annual profit (EBITDA / owner's earnings, AUD)</label>
            <div className="relative mt-1.5">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
              <input id="v-profit" inputMode="numeric" value={profit} onChange={(e) => setProfit(e.target.value)}
                placeholder="e.g. 150,000"
                className="w-full h-11 rounded-lg border border-input bg-white pl-7 pr-3 outline-none focus:ring-2 focus:ring-brand" />
            </div>
            <p className="text-xs text-muted-foreground mt-1">Profit before owner's salary, interest, tax and one-offs.</p>
          </div>

          <div>
            <label className="text-sm font-semibold" htmlFor="v-years">Years established</label>
            <input id="v-years" inputMode="numeric" value={years} onChange={(e) => setYears(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="e.g. 8"
              className="mt-1.5 w-full h-11 rounded-lg border border-input bg-white px-3 outline-none focus:ring-2 focus:ring-brand" />
          </div>

          <div>
            <label className="text-sm font-semibold" htmlFor="v-indep">How does it run without the owner?</label>
            <input id="v-indep" type="range" min={0} max={100} step={10} value={independence}
              onChange={(e) => setIndependence(Number(e.target.value))}
              className="mt-2 w-full accent-[#1f83b8]" />
            <div className="flex justify-between text-xs text-muted-foreground mt-1">
              <span>Owner does everything</span>
              <span>Runs under management</span>
            </div>
          </div>

          <div>
            <span className="text-sm font-semibold">Revenue trend (last 2–3 years)</span>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {([
                ["declining", "Declining", TrendingDown],
                ["stable", "Stable", Minus],
                ["growing", "Growing", TrendingUp],
              ] as const).map(([key, label, Icon]) => (
                <button key={key} type="button" onClick={() => setGrowth(key)}
                  className={`h-10 rounded-lg border text-sm font-medium inline-flex items-center justify-center gap-1.5 transition ${growth === key ? "border-brand bg-brand/10 text-foreground" : "border-input bg-white text-muted-foreground hover:border-brand/40"}`}>
                  <Icon className="size-4" />{label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Result */}
        <div className="rounded-2xl border border-border bg-card p-6 flex flex-col">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Estimated value</h2>
          {result ? (
            <>
              <div className="mt-3">
                <div className="text-4xl font-bold tracking-tight">{fmt(result.mid)}</div>
                <div className="text-sm text-muted-foreground mt-1">
                  midpoint at {result.multMid.toFixed(1)}× earnings
                </div>
              </div>

              {/* Range visual: low—high band with midpoint marker */}
              <div className="mt-6" role="img" aria-label={`Valuation range from ${fmt(result.low)} to ${fmt(result.high)}, midpoint ${fmt(result.mid)}`}>
                <div className="relative h-3 rounded-full bg-muted">
                  <div className="absolute inset-y-0 rounded-full" style={{ left: "8%", right: "8%", background: "#1f83b8" }} />
                  <div className="absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 size-5 rounded-full bg-white border-[3px]" style={{ borderColor: "#1f83b8" }} />
                </div>
                <div className="flex justify-between mt-2 text-sm">
                  <div>
                    <div className="font-semibold">{fmt(result.low)}</div>
                    <div className="text-xs text-muted-foreground">Conservative · {result.multLow.toFixed(1)}×</div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold">{fmt(result.high)}</div>
                    <div className="text-xs text-muted-foreground">Optimistic · {result.multHigh.toFixed(1)}×</div>
                  </div>
                </div>
              </div>

              {showComp && comp && (
                <div className="mt-6 rounded-xl border border-brand/25 bg-brand/5 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Radar className="size-4 text-brand" /> Live market check
                  </div>
                  <p className="mt-1.5 text-sm text-foreground/90">
                    Across <b>{comp.count}</b> priced {industry.toLowerCase()} listings on Utopia.Broker right now:
                    median asking <b>{comp.median_price_cents ? fmt(comp.median_price_cents / 100) : "—"}</b>
                    {comp.median_multiple ? <> · median multiple <b>{Number(comp.median_multiple).toFixed(1)}× EBITDA</b></> : null}.
                  </p>
                </div>
              )}

              <div className="mt-6 rounded-xl bg-muted/60 p-4 text-xs text-muted-foreground leading-relaxed">
                Indicative only — based on typical earnings multiples for {industry.toLowerCase()} businesses in Australia.
                Asset values, lease terms, customer concentration and transferability all move the real number.
                A broker appraisal or accountant's valuation should confirm it.
              </div>

              <div className="mt-auto pt-6 flex flex-wrap gap-3">
                <Link to="/sell" className="inline-flex items-center rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-brand-foreground hover:opacity-90">
                  List your business
                </Link>
                <Link to="/listings" search={{ industry }} className="inline-flex items-center rounded-full border border-foreground/15 bg-white px-6 py-2.5 text-sm font-semibold hover:border-brand hover:text-brand transition">
                  See {industry} listings
                </Link>
              </div>
            </>
          ) : (
            <div className="mt-3 flex-1 grid place-items-center text-center">
              <div className="max-w-xs">
                <div className="size-14 rounded-full bg-brand/10 text-brand grid place-items-center mx-auto mb-3">
                  <Calculator className="size-7" />
                </div>
                <p className="text-sm text-muted-foreground">
                  Enter your annual profit on the left and we'll estimate a fair asking range instantly. Nothing is stored or sent anywhere.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
