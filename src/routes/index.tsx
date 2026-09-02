import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Search, ChevronDown, Briefcase, Calculator, Users, Globe } from "lucide-react";
import { ENABLED_COUNTRIES, countrySlug } from "@/lib/geo";
import { useMarket } from "@/components/site/MarketSwitcher";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { INDUSTRIES } from "@/lib/plans";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { ListingCard } from "@/components/site/ListingCard";
import { JsonLd, siteOrigin } from "@/components/site/JsonLd";
import { hreflangLinks, ogLocaleMeta } from "@/lib/i18n";

export const Route = createFileRoute("/")({
  head: () => {
    const title = "Utopia.Broker — Buy & sell businesses worldwide";
    const description = "The global marketplace for businesses and franchises for sale. Search across 9 markets in local currency, connect with verified brokers, and list your business in minutes.";
    const url = "https://utopia.broker/";
    return {
      meta: [
        { title },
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

const fallbackListings = [
  { title: "Full-service Marketing Agency in the Illawarra Region", price_label: "$290,000 + SAV", summary: "Premier Full-Service Marketing Agency in the Illawarra Region.", image_url: "https://images.seekbusiness.com.au/client/original/24085/260x195/e8d91bf1-c20c-433c-80a6-9547adee6b06.jpg", location_state: "NSW", location_city: "Wollongong", is_franchise: false, boosted: false, slug: null },
  { title: "Sydney North After-Hours Office Cleaning — Guaranteed Clients", price_label: "$19,750 - $32,700", summary: "Earn great after-hours income with flexible work and guaranteed initial contracts.", image_url: "https://images.seekbusiness.com.au/client/original/12508/260x195/5702add2-fc89-48c2-b9e4-3a79750fc10e.jpg", location_state: "NSW", location_city: "Sydney", is_franchise: true, boosted: true, slug: null },
  { title: "Turnkey Premium Fishing & Whale Watching Cruise Business", price_label: "$450,000 - $500,000", summary: "Purpose Built to AMSA requirements. NSW 2C / 2D / 3C Survey.", image_url: "https://images.seekbusiness.com.au/client/original/81877/260x195/aa34f521-d63e-456e-820f-1fa79ed79efc.jpg", location_state: "NSW", location_city: "Sydney", is_franchise: false, boosted: false, slug: null },
  { title: "NDIS Support Coordination Provider — 330 Active Participants", price_label: "P.O.A", summary: "Profitable NDIS-registered provider with 330 active participants.", image_url: "https://images.seekbusiness.com.au/client/original/3739/260x195/dd86d974-cff7-4b7f-af98-c97659a70e94.jpg", location_state: "VIC", location_city: "Geelong", is_franchise: false, boosted: false, slug: null },
  { title: "JAX Tyres & Auto Franchise — Edwardstown", price_label: "P.O.A", summary: "Drive your future to success with JAX Tyres & Auto.", image_url: "https://images.seekbusiness.com.au/client/original/20170/260x195/60b24e21-0dac-4c54-9c4c-78c4245a8cda.jpg", location_state: "SA", location_city: "Edwardstown", is_franchise: true, boosted: false, slug: null },
  { title: "Jamaica Blue Cafe — Noosa Civic Shopping Centre", price_label: "P.O.A", summary: "An existing Jamaica Blue cafe in a prime Noosa shopping centre.", image_url: "https://images.seekbusiness.com.au/client/original/1270/260x195/dfc9e947-140f-442f-89d2-04b6dd7690f8.jpg", location_state: "QLD", location_city: "Noosa Heads", is_franchise: true, boosted: true, slug: null },
];

const globalStats = [
  { value: "9", label: "markets live" },
  { value: "6", label: "currencies supported" },
  { value: "24/7", label: "cross-border enquiries" },
  { value: "180+", label: "verified brokers" },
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
  const [items, setItems] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [industry, setIndustry] = useState("");
  const { code: market, choose } = useMarket();
  const [country, setCountry] = useState("");

  useEffect(() => {
    supabase.from("listings").select("*").eq("status", "active")
      .order("boosted", { ascending: false }).order("created_at", { ascending: false }).limit(8)
      .then(({ data }) => setItems(data ?? []));
  }, []);

  useEffect(() => { setCountry(market); }, [market]);

  const display = items.length > 0 ? items : fallbackListings;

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
      <section className="relative bg-navy text-navy-foreground overflow-hidden">
        <div className="absolute inset-0 opacity-[0.08] pointer-events-none" aria-hidden
          style={{ backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)", backgroundSize: "24px 24px" }} />
        <div className="absolute inset-0 bg-gradient-to-br from-brand/15 via-transparent to-accent/20 pointer-events-none" aria-hidden />
        <div className="absolute -top-24 -right-24 size-[420px] rounded-full bg-brand/30 blur-3xl pointer-events-none" aria-hidden />
        <div className="absolute -bottom-32 -left-32 size-[520px] rounded-full bg-accent/20 blur-3xl pointer-events-none" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-4 pt-12 pb-10 md:pt-16 md:pb-14">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-brand font-semibold">
              <Globe className="size-3.5" /> Global marketplace · 9 markets
            </span>
            <h1 className="mt-3 text-3xl sm:text-4xl md:text-5xl font-semibold text-balance leading-[1.05]">
              Buy a business anywhere.<br className="hidden sm:block" />
              <span className="text-brand">Sell yours to the world.</span>
            </h1>
            <p className="mt-4 text-[15px] md:text-base text-white/75 max-w-xl text-pretty">
              One marketplace for buyers, private sellers and brokers across Australia, New Zealand, the US, UK,
              Canada, Ireland, Singapore, South Africa and Indonesia — every listing in its local currency.
            </p>
          </div>

          <form onSubmit={search} className="mt-8 rounded-2xl bg-white/[0.07] backdrop-blur-xl ring-1 ring-white/10 p-3 md:p-4 shadow-lg shadow-black/10">
            <div className="grid grid-cols-1 md:grid-cols-[1.2fr_1fr_1fr_auto] gap-2 md:gap-3">
              <div className="relative">
                <Search className="size-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={q} onChange={(e) => setQ(e.target.value)}
                  type="text" placeholder="Keywords — e.g. cafe, agency"
                  aria-label="Keywords"
                  className="w-full h-12 rounded-lg bg-white text-foreground placeholder:text-muted-foreground pl-10 pr-3 outline-none focus:ring-2 focus:ring-brand"
                />
              </div>
              <div className="relative">
                <select value={industry} onChange={(e) => setIndustry(e.target.value)} aria-label="Industry"
                  className="w-full h-12 rounded-lg bg-white text-foreground px-3 pr-9 appearance-none outline-none focus:ring-2 focus:ring-brand">
                  <option value="">All industries</option>
                  {INDUSTRIES.map((i) => <option key={i}>{i}</option>)}
                </select>
                <ChevronDown className="size-4 text-muted-foreground absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              <div className="relative">
                <Globe className="size-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 z-10" />
                <select
                  value={country} onChange={(e) => { setCountry(e.target.value); if (e.target.value) choose(e.target.value); }}
                  aria-label="Market"
                  className="w-full h-12 rounded-lg bg-white text-foreground pl-10 pr-9 appearance-none outline-none focus:ring-2 focus:ring-brand"
                >
                  <option value="">Anywhere in the world</option>
                  {ENABLED_COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                </select>
                <ChevronDown className="size-4 text-muted-foreground absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              <button type="submit" className="h-12 rounded-full bg-brand px-8 font-bold tracking-wide text-brand-foreground hover:opacity-90 active:translate-y-px transition shadow-md shadow-brand/20">
                FIND
              </button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/70">
              <span className="uppercase tracking-wider text-white/50">Popular:</span>
              {["Cafe", "Cleaning", "Franchise", "Online"].map((p) => (
                <Link key={p} to="/listings" search={{ q: p }} className="hover:text-white underline-offset-4 hover:underline">{p}</Link>
              ))}
              <span className="ml-auto"><Link to="/listings" className="text-white/85 hover:text-white">Browse all ›</Link></span>
            </div>
          </form>
        </div>
      </section>

      {/* Global trust bar */}
      <section className="bg-navy/95 text-navy-foreground border-t border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-6 grid grid-cols-2 md:grid-cols-4 gap-6">
          {globalStats.map((s) => (
            <div key={s.label}>
              <p className="text-2xl font-semibold text-brand">{s.value}</p>
              <p className="text-xs uppercase tracking-[0.14em] text-white/60 mt-1">{s.label}</p>
            </div>
          ))}
        </div>
      </section>


      {/* Recommended listings */}
      <section className="bg-background relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none warm-gradient opacity-60" aria-hidden />
        <div className="relative mx-auto max-w-7xl px-4 py-14">
          <div className="flex items-end justify-between mb-6 gap-4">
            <div>
              <span className="text-[11px] uppercase tracking-[0.18em] text-brand font-semibold">Marketplace</span>
              <h2 className="text-2xl md:text-3xl font-semibold mt-1">{items.length ? "Latest listings" : "Recommended for you"}</h2>
            </div>
            <Link to="/listings" className="hidden sm:inline text-sm text-brand hover:underline shrink-0">View all ›</Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {display.map((l: any, idx: number) => (
              <ListingCard key={l.id ?? idx} listing={l} />
            ))}
          </div>
          <div className="mt-10 text-center">
            <Link to="/listings" className="inline-flex items-center rounded-full border border-foreground/15 bg-white px-6 py-3 text-sm font-semibold hover:border-brand hover:text-brand transition">
              View all listings →
            </Link>
          </div>
        </div>
      </section>


      {/* Smart tools */}
      <section className="bg-muted/40 border-y border-border">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <span className="text-[11px] uppercase tracking-[0.18em] text-brand font-semibold">Tools, not just listings</span>
          <h2 className="text-2xl font-bold mt-1 mb-6">Smarter than a classifieds board</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <Link to="/valuation" className="flex items-start gap-4 rounded-2xl bg-card border border-border p-5 shadow-sm hover:shadow-lg transition">
              <div className="size-12 rounded-full bg-brand/10 text-brand grid place-items-center shrink-0"><Calculator className="size-6" /></div>
              <div>
                <h3 className="font-bold text-lg">Value a business instantly</h3>
                <p className="text-sm text-muted-foreground mt-1">Free valuation calculator built on real industry multiples. Know a fair price before you buy or sell.</p>
              </div>
            </Link>
            <Link to="/brokers" className="flex items-start gap-4 rounded-2xl bg-card border border-border p-5 shadow-sm hover:shadow-lg transition">
              <div className="size-12 rounded-full bg-brand/10 text-brand grid place-items-center shrink-0"><Users className="size-6" /></div>
              <div>
                <h3 className="font-bold text-lg">Meet the brokers</h3>
                <p className="text-sm text-muted-foreground mt-1">Every broker gets a free branded profile with live performance analytics — not just an invoice.</p>
              </div>
            </Link>
            <Link to="/advice" className="flex items-start gap-4 rounded-2xl bg-card border border-border p-5 shadow-sm hover:shadow-lg transition">
              <div className="size-12 rounded-full bg-brand/10 text-brand grid place-items-center shrink-0"><Briefcase className="size-6" /></div>
              <div>
                <h3 className="font-bold text-lg">Buying & selling guides</h3>
                <p className="text-sm text-muted-foreground mt-1">Step-by-step guides to due diligence, negotiation and settlement, localised for every market we operate in.</p>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* Markets */}
      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <span className="text-[11px] uppercase tracking-[0.18em] text-brand font-semibold">Worldwide</span>
          <div className="flex items-end justify-between gap-4 mb-6">
            <h2 className="text-2xl md:text-3xl font-semibold mt-1">Browse by market</h2>
            <Link to="/listings" className="hidden sm:inline text-sm text-brand hover:underline shrink-0">All markets ›</Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {ENABLED_COUNTRIES.map((c) => (
              <Link
                key={c.code}
                to="/businesses-for-sale/$country"
                params={{ country: countrySlug(c) }}
                className="group rounded-2xl border border-border bg-card p-4 card-lift"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold tracking-[0.16em] text-muted-foreground">{c.code}</span>
                  <Globe className="size-4 text-brand opacity-70 group-hover:opacity-100 transition" />
                </div>
                <p className="mt-3 font-semibold leading-tight">{c.name}</p>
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
      <section className="bg-muted/40 border-y border-border">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <h2 className="text-2xl font-bold mb-2">Quick links</h2>
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mt-6 mb-3">Browse by industry</h3>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm mb-4">
            {INDUSTRIES.map((i) => (
              <Link key={i} to="/listings" search={{ industry: i }} className="text-brand hover:underline">{i}</Link>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground border-t border-border pt-4">
            {subIndustries.map((i) => (
              <Link key={i} to="/listings" search={{ q: i }} className="hover:text-brand hover:underline">{i}</Link>
            ))}
          </div>
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mt-8 mb-3">Browse by market</h3>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {ENABLED_COUNTRIES.map((c) => (
              <Link key={c.code} to="/businesses-for-sale/$country" params={{ country: countrySlug(c) }} className="text-brand hover:underline">
                Businesses for sale in {c.name}
              </Link>
            ))}
          </div>
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mt-8 mb-3">Major cities</h3>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {majorCities.map((c) => (
              <Link key={c} to="/listings" search={{ q: c }} className="text-brand hover:underline">{c}</Link>
            ))}
          </div>
        </div>
      </section>
      </main>

      <SiteFooter />
    </div>
  );
}
