import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Search, MapPin, ChevronDown, Menu, X, ArrowUpRight, ArrowRight, Sparkles, ShieldCheck, Zap, Activity } from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { INDUSTRIES, formatAud } from "@/lib/plans";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Utopia.Broker — A calmer marketplace for buying & selling businesses" },
      { name: "description", content: "Australia's editorial marketplace for buying, selling and brokering businesses. Built for buyers, private sellers and brokers." },
    ],
  }),
  component: Index,
});

const fallbackListings = [
  { title: "Full-service Marketing Agency in the Illawarra Region", price_label: "$290,000 + SAV", summary: "Premier full-service marketing agency. 14 retainers, AU$1.6M turnover, calm handover.", image_url: "https://images.seekbusiness.com.au/client/original/24085/260x195/e8d91bf1-c20c-433c-80a6-9547adee6b06.jpg", location_state: "NSW", location_city: "Wollongong", is_franchise: false, boosted: false, slug: null, industry: "Marketing" },
  { title: "Sydney North After-Hours Office Cleaning — Guaranteed Clients", price_label: "$19,750 – $32,700", summary: "Earn great after-hours income with flexible work and guaranteed initial contracts.", image_url: "https://images.seekbusiness.com.au/client/original/12508/260x195/5702add2-fc89-48c2-b9e4-3a79750fc10e.jpg", location_state: "NSW", location_city: "Sydney", is_franchise: true, boosted: true, slug: null, industry: "Cleaning" },
  { title: "Turnkey Premium Fishing & Whale Watching Cruise Business", price_label: "$450,000 – $500,000", summary: "Purpose built to AMSA requirements. NSW 2C / 2D / 3C survey, vessels included.", image_url: "https://images.seekbusiness.com.au/client/original/81877/260x195/aa34f521-d63e-456e-820f-1fa79ed79efc.jpg", location_state: "NSW", location_city: "Sydney", is_franchise: false, boosted: false, slug: null, industry: "Tourism" },
  { title: "NDIS Support Coordination Provider — 330 Active Participants", price_label: "P.O.A", summary: "Profitable NDIS-registered provider with 330 active participants and tenured team.", image_url: "https://images.seekbusiness.com.au/client/original/3739/260x195/dd86d974-cff7-4b7f-af98-c97659a70e94.jpg", location_state: "VIC", location_city: "Geelong", is_franchise: false, boosted: false, slug: null, industry: "Health" },
  { title: "JAX Tyres & Auto Franchise — Edwardstown", price_label: "P.O.A", summary: "Established franchise territory. Network support, training and brand pull included.", image_url: "https://images.seekbusiness.com.au/client/original/20170/260x195/60b24e21-0dac-4c54-9c4c-78c4245a8cda.jpg", location_state: "SA", location_city: "Edwardstown", is_franchise: true, boosted: false, slug: null, industry: "Automotive" },
  { title: "Jamaica Blue Cafe — Noosa Civic Shopping Centre", price_label: "P.O.A", summary: "An existing Jamaica Blue cafe in a prime Noosa shopping centre. Stable trade.", image_url: "https://images.seekbusiness.com.au/client/original/1270/260x195/dfc9e947-140f-442f-89d2-04b6dd7690f8.jpg", location_state: "QLD", location_city: "Noosa Heads", is_franchise: true, boosted: true, slug: null, industry: "Food & Drink" },
];

const cities = [
  { name: "SYDNEY", state: "NSW", img: "https://www.seekbusiness.com.au/images/sydney.png", coord: "33.86°S · 151.20°E" },
  { name: "MELBOURNE", state: "VIC", img: "https://www.seekbusiness.com.au/images/melbourne.png", coord: "37.81°S · 144.96°E" },
  { name: "BRISBANE", state: "QLD", img: "https://www.seekbusiness.com.au/images/brisbane.png", coord: "27.47°S · 153.03°E" },
  { name: "PERTH", state: "WA", img: "https://www.seekbusiness.com.au/images/perth.png", coord: "31.95°S · 115.86°E" },
];

const subIndustries = [
  "Catering & Events", "Coffee, Cafes & Restaurants", "Pubs, Bars & Clubs", "Takeaway & Casual Dining",
  "Vending", "Hair, Beauty & Spa", "Health & Medical", "Sport, Fitness & Adventure",
  "Convenience, Grocery & Liquor", "Fashion", "Gifts & Florists", "Homewares & furniture",
  "Automotive & Marine", "Building & Construction", "Business services", "Manufacturing, Wholesale & Distribution",
  "Aged Care & Retirement", "Education, Coaching & Training", "Real Estate & Property", "Cleaning",
];

const tickerItems = [
  "12,408 active listings",
  "1,294 brokers verified",
  "$2.1B+ in business value transacted",
  "Avg. enquiry response · 4h 12m",
  "New listings this week · 318",
  "Franchises live · 1,872",
  "Buyers active in last 24h · 9,431",
];

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5 select-none">
      <div className="size-6 rounded-sm bg-navy relative overflow-hidden">
        <span className="absolute inset-0 m-auto size-2.5 rounded-full bg-brand" />
        <span className="absolute top-1 right-1 size-1 rounded-full bg-white/70" />
      </div>
      <span className="text-[17px] font-semibold tracking-tight">
        <span className="text-navy">Utopia</span>
        <span className="text-brand">.Broker</span>
      </span>
    </Link>
  );
}

function Index() {
  const { user, signOut } = useAuth();
  const nav = useNavigate();
  const [items, setItems] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [industry, setIndustry] = useState("");
  const [location, setLocation] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    supabase.from("listings").select("*").eq("status", "active")
      .order("boosted", { ascending: false }).order("created_at", { ascending: false }).limit(6)
      .then(({ data }) => setItems(data ?? []));
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const display = items.length > 0 ? items : fallbackListings;

  function search(e: React.FormEvent) {
    e.preventDefault();
    nav({ to: "/listings", search: { q: q || undefined, industry: industry || undefined, state: location || undefined } });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className={`sticky top-0 z-40 transition-colors ${scrolled ? "bg-white/80 backdrop-blur border-b border-border" : "bg-transparent border-b border-transparent"}`}>
        <div className="mx-auto max-w-7xl px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Logo />
            <span className="hidden md:inline-flex chip"><span className="size-1.5 rounded-full bg-brand blink" />Live · AU marketplace</span>
          </div>
          <nav className="hidden lg:flex items-center gap-7 text-[13px] text-foreground/70 uppercase tracking-wide">
            <Link to="/listings" className="hover:text-foreground">Buy</Link>
            <Link to="/sell" className="hover:text-foreground">Sell</Link>
            <Link to="/listings" search={{ franchise: true }} className="hover:text-foreground">Franchise</Link>
            <Link to="/pricing" className="hover:text-foreground">Pricing</Link>
            <Link to="/advice" className="hover:text-foreground">Advice</Link>
          </nav>
          <div className="flex items-center gap-3">
            {user ? (
              <>
                <Link to="/dashboard" className="hidden sm:inline text-[13px] uppercase tracking-wide text-foreground/70 hover:text-foreground">Dashboard</Link>
                <button onClick={() => signOut()} className="hidden sm:inline text-[13px] uppercase tracking-wide text-foreground/70 hover:text-foreground">Sign out</button>
              </>
            ) : (
              <>
                <Link to="/auth" search={{ mode: "signin" }} className="hidden sm:inline text-[13px] uppercase tracking-wide text-foreground/70 hover:text-foreground">Sign in</Link>
              </>
            )}
            <Link to="/sell" className="hidden sm:inline-flex items-center gap-1.5 rounded-sm bg-foreground px-3.5 py-2 text-[12px] uppercase tracking-wider font-semibold text-background hover:bg-brand hover:text-brand-foreground transition">
              List business <ArrowUpRight className="size-3.5" />
            </Link>
            <button aria-label="Menu" onClick={() => setMenuOpen((v) => !v)} className="lg:hidden p-2">
              {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div className="lg:hidden border-t border-border bg-white">
            <nav className="mx-auto max-w-7xl px-4 py-3 flex flex-col gap-1 text-[14px]">
              {[
                { to: "/listings", label: "Buy a business" },
                { to: "/sell", label: "Sell a business" },
                { to: "/pricing", label: "Pricing" },
                { to: "/advice", label: "Advice & tips" },
              ].map((l) => (
                <Link key={l.to} to={l.to} onClick={() => setMenuOpen(false)} className="py-2.5 border-b border-border last:border-0 flex items-center justify-between">
                  {l.label} <ArrowRight className="size-4 text-muted-foreground" />
                </Link>
              ))}
              <div className="pt-3 flex flex-col gap-2">
                {user ? (
                  <button onClick={() => { setMenuOpen(false); signOut(); }} className="py-2 text-left">Sign out</button>
                ) : (
                  <Link to="/auth" search={{ mode: "signin" }} onClick={() => setMenuOpen(false)} className="py-2">Sign in / Register</Link>
                )}
                <Link to="/sell" onClick={() => setMenuOpen(false)} className="py-3 rounded-sm bg-foreground text-background text-center font-semibold uppercase tracking-wider text-sm">List your business</Link>
              </div>
            </nav>
          </div>
        )}
      </header>

      {/* Editorial hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 grid-bg radial-fade pointer-events-none" />
        <div className="relative mx-auto max-w-7xl px-4 pt-10 md:pt-16 pb-12">
          <div className="grid grid-cols-12 gap-6 items-end">
            <div className="col-span-12 lg:col-span-8">
              <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.2em] text-muted-foreground rise">
                <span>№ 001</span>
                <span className="h-px w-8 bg-border" />
                <span>Vol. 26 · Winter</span>
                <span className="h-px w-8 bg-border" />
                <span className="text-foreground">The Marketplace Issue</span>
              </div>
              <h1 className="mt-5 text-[40px] sm:text-[64px] lg:text-[88px] leading-[0.95] font-bold tracking-[-0.04em] rise">
                Buy a business.<br />
                <span className="text-muted-foreground">Sell a business.</span><br />
                <span className="text-brand">Quietly. Properly.</span>
              </h1>
              <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-foreground/80 rise">
                Utopia.Broker is a calmer marketplace for Australian buyers, private sellers and brokers — built around clean listings, verified leads and honest pricing.
              </p>
            </div>
            <div className="col-span-12 lg:col-span-4 lg:pl-8 lg:border-l border-border space-y-5 rise">
              <Stat label="Active listings" value="12,408" trend="+318 this week" />
              <Stat label="Brokers verified" value="1,294" trend="ASIC checked" />
              <Stat label="Avg. enquiry response" value="4h 12m" trend="↓ 18% vs Q2" />
            </div>
          </div>

          {/* Search bar */}
          <form onSubmit={search} className="mt-12 rise">
            <div className="hairline pt-3 mb-2 flex items-center justify-between text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
              <span>Find — input.search</span>
              <span className="flex items-center gap-2">Press <span className="kbd">↵</span> to search</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-[1.4fr_1fr_1fr_auto] gap-px bg-border border border-border rounded-sm overflow-hidden">
              <Field icon={<Search className="size-4" />} label="What">
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="cafe, agency, NDIS provider…" className="w-full bg-transparent outline-none placeholder:text-muted-foreground/70" />
              </Field>
              <Field icon={<Sparkles className="size-4" />} label="Industry">
                <select value={industry} onChange={(e) => setIndustry(e.target.value)} className="w-full bg-transparent outline-none appearance-none">
                  <option value="">All industries</option>
                  {INDUSTRIES.map((i) => <option key={i}>{i}</option>)}
                </select>
              </Field>
              <Field icon={<MapPin className="size-4" />} label="Where">
                <input value={location} onChange={(e) => setLocation(e.target.value.toUpperCase())} placeholder="NSW · VIC · QLD…" className="w-full bg-transparent outline-none placeholder:text-muted-foreground/70" />
              </Field>
              <button type="submit" className="flex items-center justify-center gap-2 bg-foreground text-background px-7 py-4 text-[12px] uppercase tracking-[0.2em] font-semibold hover:bg-brand hover:text-brand-foreground transition">
                Find <ArrowRight className="size-4" />
              </button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="uppercase tracking-wider">Trending</span>
              {["Cafe", "Agency", "Cleaning", "NDIS", "Franchise"].map((t) => (
                <button key={t} type="button" onClick={() => { setQ(t); nav({ to: "/listings", search: { q: t } }); }} className="chip hover:text-foreground hover:border-brand transition">{t}</button>
              ))}
            </div>
          </form>
        </div>

        {/* Live ticker */}
        <div className="border-y border-border bg-foreground text-background overflow-hidden">
          <div className="flex whitespace-nowrap marquee py-3 text-[12px] uppercase tracking-[0.2em]">
            {[...tickerItems, ...tickerItems].map((t, i) => (
              <span key={i} className="px-8 flex items-center gap-3">
                <span className="size-1.5 rounded-full bg-brand" />{t}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Three pillars */}
      <section className="bg-background">
        <div className="mx-auto max-w-7xl px-4 py-16">
          <div className="flex items-end justify-between mb-8">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">§ 02 · How it works</p>
              <h2 className="mt-2 text-3xl md:text-4xl font-bold tracking-tight">Three doors. One marketplace.</h2>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-border border border-border rounded-sm overflow-hidden">
            <Pillar n="01" title="Buyers" body="Browse verified listings. Save searches. Talk to sellers directly with traceable enquiries." cta="Browse businesses" to="/listings" />
            <Pillar n="02" title="Private sellers" body="One business, one calm listing. Pay once. Manage your inbox without phone spam." cta="List a business" to="/sell" />
            <Pillar n="03" title="Brokers" body="Subscription plans with boosted slots, multi-listing tools and dashboard analytics." cta="See broker plans" to="/pricing" />
          </div>
        </div>
      </section>

      {/* Listings — magazine grid */}
      <section className="bg-ice border-y border-border">
        <div className="mx-auto max-w-7xl px-4 py-16">
          <div className="flex items-end justify-between mb-8">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">§ 03 · {items.length ? "Live" : "Editor's selection"}</p>
              <h2 className="mt-2 text-3xl md:text-4xl font-bold tracking-tight">{items.length ? "Latest on the market" : "Recommended this week"}</h2>
            </div>
            <Link to="/listings" className="hidden sm:inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-brand">
              View all <ArrowUpRight className="size-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px bg-border border border-border rounded-sm overflow-hidden">
            {display.slice(0, 6).map((l: any, idx: number) => (
              <ListingCard key={l.id ?? idx} idx={idx} listing={l} />
            ))}
          </div>
        </div>
      </section>

      {/* Cities — Nordic atlas */}
      <section className="bg-background">
        <div className="mx-auto max-w-7xl px-4 py-16">
          <div className="flex items-end justify-between mb-8">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">§ 04 · Atlas</p>
              <h2 className="mt-2 text-3xl md:text-4xl font-bold tracking-tight">Browse by capital</h2>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {cities.map((c, i) => (
              <Link key={c.name} to="/listings" search={{ state: c.state }} className="group relative block overflow-hidden rounded-sm aspect-[4/5] bg-navy lift border border-border">
                <img src={c.img} alt={`Businesses for sale in ${c.name}`} loading="lazy"
                  className="absolute inset-0 size-full object-cover opacity-60 group-hover:opacity-90 group-hover:scale-105 transition duration-700" />
                <div className="absolute inset-0 bg-gradient-to-t from-navy via-navy/40 to-transparent" />
                <div className="absolute inset-0 grid-bg-navy opacity-40" />
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-[10px] uppercase tracking-[0.2em] text-white/70">
                  <span>№ 0{i + 1}</span>
                  <span>{c.coord}</span>
                </div>
                <div className="absolute bottom-0 left-0 right-0 p-4">
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-white font-bold tracking-tight text-2xl">{c.name}</p>
                      <p className="text-white/60 text-[11px] uppercase tracking-[0.2em] mt-1">{c.state} · 412 listings</p>
                    </div>
                    <ArrowUpRight className="size-5 text-white/80 group-hover:text-brand transition" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Trust strip */}
      <section className="bg-foreground text-background noise">
        <div className="mx-auto max-w-7xl px-4 py-16 grid grid-cols-1 md:grid-cols-3 gap-px bg-white/10 border border-white/10">
          <Trust icon={<ShieldCheck className="size-5" />} title="Verified brokers" body="All brokers are ASIC-checked before listing. Buyers see who they're talking to." />
          <Trust icon={<Zap className="size-5" />} title="Honest pricing" body="Flat ad packs and broker subscriptions in AUD. GST shown at checkout. No surprises." />
          <Trust icon={<Activity className="size-5" />} title="Real signals" body="Listing-level analytics: views, enquiry quality and conversion — not vanity numbers." />
        </div>
      </section>

      {/* Advice */}
      <section className="bg-ice border-y border-border">
        <div className="mx-auto max-w-7xl px-4 py-16">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-end">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">§ 05 · Field notes</p>
              <h2 className="mt-2 text-3xl md:text-4xl font-bold tracking-tight">Read before you transact.</h2>
              <p className="mt-3 text-foreground/80 max-w-md">Guides for both sides of the table — written by operators who have actually bought, sold and brokered businesses in Australia.</p>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <AdviceCard title="How to buy a business" sub="A 12-step buyer playbook" />
              <AdviceCard title="How to sell a business" sub="What private sellers get wrong" />
            </div>
          </div>
        </div>
      </section>

      {/* Quick links */}
      <section className="bg-background">
        <div className="mx-auto max-w-7xl px-4 py-16">
          <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">§ 06 · Index</p>
          <h2 className="mt-2 text-3xl md:text-4xl font-bold tracking-tight mb-8">Browse the whole shelf</h2>

          <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-[0.2em] mb-3">By industry</h3>
          <div className="flex flex-wrap gap-2 mb-8">
            {INDUSTRIES.map((i) => (
              <Link key={i} to="/listings" search={{ industry: i }} className="chip hover:text-foreground hover:border-brand transition">{i}</Link>
            ))}
          </div>

          <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-[0.2em] mb-3">By sub-category</h3>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {subIndustries.map((i) => (
              <Link key={i} to="/listings" search={{ q: i }} className="text-foreground/70 hover:text-brand hover:underline underline-offset-4">{i}</Link>
            ))}
          </div>
        </div>
      </section>

      {/* CTA band */}
      <section className="relative bg-navy text-navy-foreground overflow-hidden">
        <div className="absolute inset-0 grid-bg-navy opacity-50" />
        <div className="relative mx-auto max-w-7xl px-4 py-20 text-center">
          <p className="text-[11px] uppercase tracking-[0.2em] text-white/60">§ 07 · Begin</p>
          <h2 className="mt-3 text-4xl md:text-6xl font-bold tracking-tight">Your next chapter, listed properly.</h2>
          <div className="mt-8 inline-flex items-center gap-3">
            <Link to="/sell" className="inline-flex items-center gap-2 bg-brand text-brand-foreground px-6 py-3 text-sm font-semibold uppercase tracking-wider hover:opacity-90 transition">
              List your business <ArrowUpRight className="size-4" />
            </Link>
            <Link to="/listings" className="inline-flex items-center gap-2 border border-white/30 text-white px-6 py-3 text-sm font-semibold uppercase tracking-wider hover:bg-white hover:text-navy transition">
              Browse listings
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-foreground text-background">
        <div className="mx-auto max-w-7xl px-4 pt-14 pb-8">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-8 text-sm">
            <div className="col-span-2 md:col-span-2">
              <div className="flex items-center gap-2.5">
                <div className="size-6 rounded-sm bg-background relative overflow-hidden">
                  <span className="absolute inset-0 m-auto size-2.5 rounded-full bg-brand" />
                </div>
                <span className="text-[17px] font-semibold">Utopia<span className="text-brand">.Broker</span></span>
              </div>
              <p className="mt-4 text-white/60 max-w-sm text-[13px] leading-relaxed">
                A calmer marketplace for buying and selling Australian businesses. Built in Australia, designed in the Nordic tradition.
              </p>
              <div className="mt-6 flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-white/60">
                <span className="size-1.5 rounded-full bg-brand blink" /> All systems operational
              </div>
            </div>
            <FooterCol title="Buy" links={[["/listings", "Businesses"], ["/listings", "Franchises"], ["/advice", "Buying advice"]]} />
            <FooterCol title="Sell" links={[["/sell", "List a business"], ["/pricing", "Pricing"], ["/advice", "Selling advice"]]} />
            <FooterCol title="Company" links={[["/about", "About"], ["/contact", "Contact"], ["/privacy", "Privacy"], ["/terms", "Terms"]]} />
          </div>
          <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] uppercase tracking-[0.2em] text-white/50">
            <p>© {new Date().getFullYear()} Utopia.Broker · ABN 00 000 000 000</p>
            <p>Made calmly in Australia</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function Field({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <label className="bg-background px-4 py-3 flex flex-col gap-1 group focus-within:bg-card transition">
      <span className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground flex items-center gap-1.5">{icon}{label}</span>
      <div className="text-[15px] text-foreground flex items-center gap-2">
        {children}
        <ChevronDown className="size-3.5 text-muted-foreground/50 ml-auto" />
      </div>
    </label>
  );
}

function Stat({ label, value, trend }: { label: string; value: string; trend: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border pb-3 last:border-0">
      <div>
        <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{label}</p>
        <p className="text-3xl font-bold tick">{value}</p>
      </div>
      <span className="text-[11px] text-brand tick">{trend}</span>
    </div>
  );
}

function Pillar({ n, title, body, cta, to }: { n: string; title: string; body: string; cta: string; to: string }) {
  return (
    <Link to={to} className="group bg-background p-7 flex flex-col gap-4 hover:bg-ice transition">
      <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
        <span>№ {n}</span>
        <ArrowUpRight className="size-4 text-foreground/40 group-hover:text-brand group-hover:-translate-y-0.5 group-hover:translate-x-0.5 transition" />
      </div>
      <h3 className="text-2xl font-bold tracking-tight">{title}</h3>
      <p className="text-sm text-foreground/70 leading-relaxed">{body}</p>
      <span className="mt-auto text-[12px] uppercase tracking-[0.2em] text-brand font-semibold">{cta} →</span>
    </Link>
  );
}

function ListingCard({ listing: l, idx }: { listing: any; idx: number }) {
  const inner = (
    <article className="group bg-background h-full p-5 flex flex-col gap-4 hover:bg-card transition">
      <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
        <span>№ 0{idx + 1} · {l.industry || (l.is_franchise ? "Franchise" : "Business")}</span>
        {l.boosted && <span className="text-brand">● Boosted</span>}
      </div>
      {l.image_url && (
        <div className="relative aspect-[4/3] overflow-hidden bg-muted">
          <img src={l.image_url} alt={l.title} loading="lazy" className="absolute inset-0 size-full object-cover group-hover:scale-105 transition duration-700" />
        </div>
      )}
      <div className="flex-1">
        <h3 className="text-[17px] font-bold leading-snug tracking-tight group-hover:text-brand line-clamp-2">{l.title}</h3>
        <p className="mt-2 text-sm text-foreground/65 line-clamp-2">{l.summary}</p>
      </div>
      <div className="flex items-center justify-between pt-3 border-t border-border text-sm">
        <span className="font-bold tick">{l.price_label || (l.price_cents ? formatAud(l.price_cents) : "P.O.A")}</span>
        <span className="text-muted-foreground text-[11px] uppercase tracking-wider">{[l.location_city, l.location_state].filter(Boolean).join(" · ") || "Australia"}</span>
      </div>
    </article>
  );
  return l.slug
    ? <Link to="/listings/$slug" params={{ slug: l.slug }}>{inner}</Link>
    : <Link to="/listings">{inner}</Link>;
}

function Trust({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="bg-foreground p-8 flex flex-col gap-3">
      <div className="size-10 grid place-items-center rounded-sm border border-white/20 text-brand">{icon}</div>
      <h3 className="text-xl font-bold tracking-tight">{title}</h3>
      <p className="text-sm text-white/65 leading-relaxed">{body}</p>
    </div>
  );
}

function AdviceCard({ title, sub }: { title: string; sub: string }) {
  return (
    <Link to="/advice" className="group block p-5 bg-card border border-border rounded-sm lift">
      <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{sub}</p>
      <h3 className="mt-3 text-lg font-bold tracking-tight">{title}</h3>
      <span className="mt-4 inline-flex items-center gap-1.5 text-[12px] uppercase tracking-[0.2em] text-brand font-semibold">
        Read <ArrowRight className="size-3.5 group-hover:translate-x-0.5 transition" />
      </span>
    </Link>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h4 className="text-[11px] uppercase tracking-[0.2em] text-white/50 mb-4">{title}</h4>
      <ul className="space-y-2.5">
        {links.map(([to, label]) => (
          <li key={label}><Link to={to} className="text-white/85 hover:text-brand transition">{label}</Link></li>
        ))}
      </ul>
    </div>
  );
}
