import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Search, BadgeCheck, Calculator, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { ListingCard } from "@/components/site/ListingCard";
import { JsonLd, siteOrigin } from "@/components/site/JsonLd";
import { marketLocale, DEFAULT_LOCALE } from "@/lib/i18n";
import { pageMeta } from "@/lib/seo";
import { getCountry } from "@/lib/geo";
import { t } from "@/lib/translations";

// Localized market homepage — the hreflang alternate of "/" for this market.
// Server-rendered so crawlers see real market content (not a JS shell).
export const Route = createFileRoute("/$locale/")({
  loader: async ({ params }) => {
    const locale = marketLocale(params.locale);
    if (!locale) return { listings: [] };
    // Featured listings for this market. If the hosted DB hasn't applied the
    // country migration yet the filter errors — degrade to an empty grid
    // rather than failing the page.
    const { data, error } = await supabase
      .from("listings").select("*")
      .eq("status", "active").eq("country" as any, locale.countryCode)
      .order("boosted", { ascending: false }).order("created_at", { ascending: false })
      .limit(6);
    return { listings: error ? [] : (data ?? []) };
  },
  head: ({ params }) => {
    const locale = marketLocale(params.locale) ?? DEFAULT_LOCALE;
    const m = t(locale.language).home;
    return pageMeta({
      title: m.title(locale.label),
      description: m.description(locale.label),
      path: "/",
      locale,
    });
  },
  component: MarketHome,
});

function MarketHome() {
  const { locale: code } = Route.useParams();
  const { listings } = Route.useLoaderData();
  const locale = marketLocale(code) ?? DEFAULT_LOCALE;
  const country = getCountry(locale.countryCode);
  const m = t(locale.language).home;
  const [q, setQ] = useState("");
  const origin = siteOrigin();

  const valueIcons = [BadgeCheck, ShieldCheck, Calculator];

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {listings.length > 0 && (
        <JsonLd data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          itemListElement: listings.map((l: any, i: number) => ({
            "@type": "ListItem",
            position: i + 1,
            url: l.slug ? `${origin}/listings/${l.slug}` : undefined,
            name: l.title,
          })),
        }} />
      )}
      <SiteHeader />

      <main className="flex-1">
        {/* Market hero */}
        <section className="relative bg-navy text-navy-foreground overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-brand/15 via-transparent to-accent/20 pointer-events-none" aria-hidden />
          <div className="absolute -top-24 -right-24 size-[420px] rounded-full bg-brand/30 blur-3xl pointer-events-none" aria-hidden />
          <div className="relative mx-auto max-w-7xl px-4 py-16 md:py-20">
            <span className="text-[11px] uppercase tracking-[0.18em] text-brand font-semibold">{m.heroKicker} · {locale.label}</span>
            <h1 className="mt-3 text-3xl md:text-5xl font-semibold max-w-3xl leading-tight">{m.heroTitle(locale.label)}</h1>
            <p className="mt-4 text-white/75 max-w-2xl text-[15px] md:text-base">{m.heroSub}</p>
            <form
              className="mt-7 flex flex-col sm:flex-row gap-3 max-w-2xl"
              onSubmit={(e) => e.preventDefault()}
            >
              <div className="relative flex-1">
                <Search className="size-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={m.searchPlaceholder}
                  aria-label={m.searchPlaceholder}
                  className="w-full h-12 rounded-lg bg-white text-foreground placeholder:text-muted-foreground pl-10 pr-3 outline-none focus:ring-2 focus:ring-brand" />
              </div>
              <Link to="/$locale/listings" params={{ locale: locale.code }} search={q ? { q } : {}}
                className="inline-flex items-center justify-center h-12 rounded-full bg-brand px-8 font-bold text-brand-foreground shadow-md shadow-brand/20 hover:opacity-90">
                {m.searchButton}
              </Link>
            </form>
          </div>
        </section>

        {/* Featured listings */}
        <section className="mx-auto max-w-7xl px-4 py-12 w-full">
          <div className="flex flex-wrap items-baseline justify-between gap-3 mb-5">
            <h2 className="text-2xl font-bold">{m.featured(locale.label)}</h2>
            <Link to="/$locale/listings" params={{ locale: locale.code }} className="text-sm text-brand hover:underline">
              {m.browseAll(locale.label)} ›
            </Link>
          </div>
          {listings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
              <p className="text-sm text-muted-foreground">{m.noListingsYet(locale.label)}</p>
              <p className="mt-1 text-sm">
                <Link to="/sell" className="text-brand hover:underline">{m.beFirst}</Link>
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {listings.map((l: any) => <ListingCard key={l.id} listing={l} />)}
            </div>
          )}
        </section>

        {/* Value props */}
        <section className="bg-muted/40 border-y border-border">
          <div className="mx-auto max-w-7xl px-4 py-12 grid md:grid-cols-3 gap-6">
            {m.valueProps.map((vp, i) => {
              const Icon = valueIcons[i] ?? BadgeCheck;
              return (
                <div key={vp.title} className="rounded-2xl border border-border bg-card p-6">
                  <div className="size-10 rounded-full bg-brand/15 text-brand grid place-items-center mb-4"><Icon className="size-5" /></div>
                  <h3 className="font-semibold text-lg">{vp.title}</h3>
                  <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{vp.body}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Sell CTA */}
        <section className="mx-auto max-w-7xl px-4 py-12 w-full">
          <div className="rounded-2xl bg-navy text-navy-foreground p-8 md:p-10 relative overflow-hidden flex flex-wrap items-center justify-between gap-5">
            <div className="absolute -top-20 -right-20 size-72 rounded-full bg-brand/25 blur-3xl pointer-events-none" aria-hidden />
            <div className="relative max-w-xl">
              <h2 className="text-2xl font-semibold">{m.sellTitle}</h2>
              <p className="mt-2 text-white/75 text-[15px]">{m.sellSub(country.name)}</p>
            </div>
            <div className="relative flex flex-wrap gap-3">
              <Link to="/sell" className="inline-flex items-center rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-brand-foreground hover:opacity-90">
                {m.sellCta}
              </Link>
              <Link to="/valuation" className="inline-flex items-center rounded-full ring-1 ring-white/25 px-6 py-2.5 text-sm font-semibold hover:bg-white/10">
                {m.valuationCta}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
