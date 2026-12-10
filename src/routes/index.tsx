import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Search, ChevronDown, Briefcase, Calculator, Users, Globe } from "lucide-react";
import { ENABLED_COUNTRIES, countrySlug } from "@/lib/geo";
import { useMarket } from "@/components/site/MarketSwitcher";
import { useState } from "react";
import { useSuspenseQuery } from '@tanstack/react-query';
import { publicListingsOptions } from '@/lib/public-listings-query';
import { INDUSTRIES } from "@/lib/plans";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { ListingCard } from "@/components/site/ListingCard";
import { JsonLd, siteOrigin } from "@/components/site/JsonLd";
import { hreflangLinks, ogLocaleMeta } from "@/lib/i18n";

export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(publicListingsOptions({})),
  head: () => {
    const title = "Utopia.Broker — The AI Deal Distribution Platform for Business Brokers";
    const description = "Upload a deal once. Utopia turns the financials into buyer-ready content, builds the listing and information memorandum, and matches it with relevant buyers across 9 markets.";
    const url = "https://utopia.broker/";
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
      links: [{ rel: "canonical", href: url }, ...hreflangLinks("/")],
    };
  },
  component: Index,
});

const globalStats = [
  { value: String(ENABLED_COUNTRIES.length), label: "browsable markets" },
  { value: String(new Set(ENABLED_COUNTRIES.map(country => country.currency)).size), label: "listing currencies" },
  { value: "Your brand", label: "broker profiles" },
  { value: "Buyer matching", label: "deal preparation" },
];

const subIndustries = [
  "Catering & Events", "Coffee, Cafes & Restaurants", "Pubs, Bars & Clubs", "Takeaway & Casual Dining",
  "Vending", "Hair, Beauty & Spa", "Health & Medical", "Sport, Fitness & Adventure",
  "Convenience, Grocery & Liquor", "Fashion", "Gifts & Florists", "Homewares & furniture",
  "Automotive & Marine", "Building & Construction", "Business services", "Manufacturing, Wholesale & Distribution",
  "Aged Care & Retirement", "Education, Coaching & Training", "Real Estate & Property", "Cleaning",
];

const majorCities = ["Sydney", "Melbourne", "Auckland", "London", "New York", "Los Angeles", "Toronto", "Vancouver", "Dublin", "Singapore", "Cape Town", "Johannesburg", "Jakarta", "Bali"];

function Index() {
  const nav = useNavigate();
  const { data } = useSuspenseQuery(publicListingsOptions({}));
  const items = data.items.slice(0, 8);
  const [q, setQ] = useState("");
  const [industry, setIndustry] = useState("");
  const { choose } = useMarket();
  const [country, setCountry] = useState("");

  const display = items;

  function search(e: React.FormEvent) {
    e.preventDefault();
    nav({
      to: "/listings",
      search: {
        q: q || undefined,
        industry: industry || undefined,
        country: country || undefined,
      },
    });
  }

  const origin = siteOrigin();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <JsonLd data={[
        {
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "Utopia.Broker",
          url: origin || undefined,
          description: "The global marketplace for buying and selling businesses and franchises.",
          areaServed: ["AU","NZ","US","GB","CA","IE","SG","ZA","ID"],
        },
        {
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "Utopia.Broker",
          url: origin || undefined,
          potentialAction: {
            "@type": "SearchAction",
            target: { "@type": "EntryPoint", urlTemplate: `${origin}/listings?q={search_term_string}` },
            "query-input": "required name=search_term_string",
          },
        },
      ]} />
      <SiteHeader />

      <main>
      {/* Search hero */}
      <section className="relative bg-background">
        <div className="mx-auto max-w-6xl px-4 pt-16 pb-12 md:pt-24 md:pb-16">
          <h1 className="max-w-3xl text-4xl sm:text-5xl md:text-6xl font-medium tracking-tight text-balance leading-[1.03]">
            From financials to qualified buyers.<br className="hidden sm:block" />
            <span className="text-muted-foreground">Automatically.</span>
          </h1>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <Link to="/demo" className="inline-flex h-11 items-center bg-foreground px-6 text-sm font-medium text-background hover:bg-foreground/90 transition">
              Try the live demo
            </Link>
            <span className="text-sm text-muted-foreground">
              Financials, teaser, IM and buyer matching. No sign-up for the demo.
            </span>
          </div>



          <form onSubmit={search} className="mt-10 border-y border-border bg-card">
            <div className="grid grid-cols-1 md:grid-cols-[1.3fr_1fr_1fr_auto] md:divide-x divide-border divide-y md:divide-y-0">
              <div className="relative">
                <Search className="size-4 text-muted-foreground absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  value={q} onChange={(e) => setQ(e.target.value)}
                  type="text" placeholder="Keywords — e.g. cafe, agency"
                  aria-label="Keywords"
                  className="w-full h-14 bg-transparent text-foreground placeholder:text-muted-foreground pl-11 pr-3 outline-none focus:bg-secondary/60 transition"
                />
              </div>
              <div className="relative">
                <select value={industry} onChange={(e) => setIndustry(e.target.value)} aria-label="Industry"
                  className="w-full h-14 bg-transparent text-foreground px-4 pr-9 appearance-none outline-none focus:bg-secondary/60 transition">
                  <option value="">All industries</option>
                  {INDUSTRIES.map((i) => <option key={i}>{i}</option>)}
                </select>
                <ChevronDown className="size-4 text-muted-foreground absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              <div className="relative">
                <Globe className="size-4 text-muted-foreground absolute left-4 top-1/2 -translate-y-1/2 z-10" />
                <select
                  value={country} onChange={(e) => { setCountry(e.target.value); if (e.target.value) choose(e.target.value); }}
                  aria-label="Market"
                  className="w-full h-14 bg-transparent text-foreground pl-11 pr-9 appearance-none outline-none focus:bg-secondary/60 transition"
                >
                  <option value="">Anywhere</option>
                  {ENABLED_COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                </select>
                <ChevronDown className="size-4 text-muted-foreground absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              <button type="submit" className="h-14 bg-foreground px-10 text-sm font-medium tracking-[0.08em] uppercase text-background hover:bg-foreground/90 transition">
                Search
              </button>
            </div>
          </form>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
            <span className="micro-label">Popular</span>
            {["Cafe", "Cleaning", "Franchise", "Online"].map((p) => (
              <Link key={p} to="/listings" search={{ q: p }} className="hover:text-foreground underline-offset-4 hover:underline">{p}</Link>
            ))}
            <span className="ml-auto"><Link to="/listings" className="hover:text-foreground">Browse all ›</Link></span>
          </div>
        </div>
      </section>

      {/* Global trust bar */}
      <section className="border-y border-border bg-secondary/40">
        <div className="mx-auto max-w-6xl px-4 py-10 grid grid-cols-2 md:grid-cols-4 gap-8">
          {globalStats.map((s) => (
            <div key={s.label}>
              <p className="text-3xl font-medium tracking-tight">{s.value}</p>
              <p className="micro-label mt-2">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Recommended listings */}
      <section className="bg-background">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <div className="flex items-end justify-between mb-6 gap-4">
            <div>
              <span className="micro-label">Marketplace</span>
              <h2 className="text-2xl md:text-3xl font-medium tracking-tight mt-2">Latest listings</h2>
            </div>
            <Link to="/listings" className="hidden sm:inline text-sm text-muted-foreground hover:text-foreground shrink-0">View all ›</Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {display.map((l: any, idx: number) => (
              <ListingCard key={l.id ?? idx} listing={l} />
            ))}
          </div>
          {display.length===0&&<p className="text-muted-foreground">No public listings available yet.</p>}
          <div className="mt-10 text-center">
            <Link to="/listings" className="inline-flex items-center border border-foreground/20 px-8 py-3.5 text-sm font-medium hover:bg-foreground hover:text-background transition">
              View all listings →
            </Link>
          </div>
        </div>
      </section>


      {/* Smart tools */}
      <section className="bg-secondary/40 border-y border-border">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <span className="micro-label">Tools, not just listings</span>
          <h2 className="text-2xl md:text-3xl font-medium tracking-tight mt-2 mb-8">Smarter than a classifieds board</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <Link to="/valuation" className="flex items-start gap-4 bg-card border border-border p-6 card-lift">
              <div className="size-10 border border-border text-foreground grid place-items-center shrink-0"><Calculator className="size-5" /></div>
              <div>
                <h3 className="font-medium text-base tracking-tight">Value a business instantly</h3>
                <p className="text-sm text-muted-foreground mt-1">Free valuation calculator built on real industry multiples. Know a fair price before you buy or sell.</p>
              </div>
            </Link>
            <Link to="/brokers" className="flex items-start gap-4 bg-card border border-border p-6 card-lift">
              <div className="size-10 border border-border text-foreground grid place-items-center shrink-0"><Users className="size-5" /></div>
              <div>
                <h3 className="font-medium text-base tracking-tight">Meet the brokers</h3>
                <p className="text-sm text-muted-foreground mt-1">Every broker gets a free branded profile with live performance analytics — not just an invoice.</p>
              </div>
            </Link>
            <Link to="/advice" className="flex items-start gap-4 bg-card border border-border p-6 card-lift">
              <div className="size-10 border border-border text-foreground grid place-items-center shrink-0"><Briefcase className="size-5" /></div>
              <div>
                <h3 className="font-medium text-base tracking-tight">Buying & selling guides</h3>
                <p className="text-sm text-muted-foreground mt-1">Guides to due diligence, negotiation and settlement. Confirm local requirements with your advisers.</p>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* Markets */}
      <section className="bg-background">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <span className="micro-label">Worldwide</span>
          <div className="flex items-end justify-between gap-4 mb-8">
            <h2 className="text-2xl md:text-3xl font-medium tracking-tight mt-2">Browse by market</h2>
            <Link to="/listings" className="hidden sm:inline text-sm text-muted-foreground hover:text-foreground shrink-0">All markets ›</Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {ENABLED_COUNTRIES.map((c) => (
              <Link
                key={c.code}
                to="/businesses-for-sale/$country"
                params={{ country: countrySlug(c) }}
                className="group border border-border bg-card p-5 card-lift"
              >
                <div className="flex items-center justify-between">
                  <span className="micro-label">{c.code}</span>
                  <Globe className="size-4 text-muted-foreground group-hover:text-foreground transition" />
                </div>
                <p className="mt-4 font-medium leading-tight tracking-tight">{c.name}</p>
                <p className="text-xs text-muted-foreground mt-1">Priced in {c.currency}</p>
              </Link>
            ))}
          </div>
          <p className="mt-6 text-sm text-muted-foreground max-w-2xl text-pretty">
            Every listing shows in its own currency, with the right region labels — states, provinces, nations
            or regions — so buyers anywhere read prices and places the way they do at home.
          </p>
        </div>
      </section>

      {/* Quick links */}
      <section className="bg-secondary/40 border-t border-border">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-2xl font-medium tracking-tight mb-2">Quick links</h2>
          <h3 className="micro-label mt-6 mb-3">Browse by industry</h3>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm mb-4">
            {INDUSTRIES.map((i) => (
              <Link key={i} to="/listings" search={{ industry: i }} className="text-foreground/75 hover:text-foreground hover:underline underline-offset-4">{i}</Link>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground border-t border-border pt-4">
            {subIndustries.map((i) => (
              <Link key={i} to="/listings" search={{ q: i }} className="hover:text-foreground hover:underline underline-offset-4">{i}</Link>
            ))}
          </div>
          <h3 className="micro-label mt-8 mb-3">Browse by market</h3>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {ENABLED_COUNTRIES.map((c) => (
              <Link key={c.code} to="/businesses-for-sale/$country" params={{ country: countrySlug(c) }} className="text-foreground/75 hover:text-foreground hover:underline underline-offset-4">
                Businesses for sale in {c.name}
              </Link>
            ))}
          </div>
          <h3 className="micro-label mt-8 mb-3">Major cities</h3>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {majorCities.map((c) => (
              <Link key={c} to="/listings" search={{ q: c }} className="text-foreground/75 hover:text-foreground hover:underline underline-offset-4">{c}</Link>
            ))}
          </div>
        </div>
      </section>
      </main>

      <SiteFooter />
    </div>
  );
}
