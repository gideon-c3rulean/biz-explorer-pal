import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Search, MapPin, ChevronDown, Menu, X, Briefcase, Building2 } from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { INDUSTRIES, formatAud } from "@/lib/plans";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Utopia.Broker — Businesses & franchises for sale" },
      { name: "description", content: "Find businesses and franchises for sale across Australia. Browse thousands of listings by industry and location." },
    ],
  }),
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

const cities = [
  { name: "MELBOURNE", img: "https://www.seekbusiness.com.au/images/melbourne.png" },
  { name: "SYDNEY", img: "https://www.seekbusiness.com.au/images/sydney.png" },
  { name: "BRISBANE", img: "https://www.seekbusiness.com.au/images/brisbane.png" },
  { name: "PERTH", img: "https://www.seekbusiness.com.au/images/perth.png" },
];

const subIndustries = [
  "Catering & Events", "Coffee, Cafes & Restaurants", "Pubs, Bars & Clubs", "Takeaway & Casual Dining",
  "Vending", "Hair, Beauty & Spa", "Health & Medical", "Sport, Fitness & Adventure",
  "Convenience, Grocery & Liquor", "Fashion", "Gifts & Florists", "Homewares & furniture",
  "Automotive & Marine", "Building & Construction", "Business services", "Manufacturing, Wholesale & Distribution",
  "Aged Care & Retirement", "Education, Coaching & Training", "Real Estate & Property", "Cleaning",
];

const majorCities = ["Sydney", "Melbourne", "Brisbane", "Perth", "Adelaide", "Canberra", "Hobart", "Darwin", "Sunshine Coast", "Gold Coast"];

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5 select-none">
      <div className="size-6 rounded-xl bg-navy relative overflow-hidden">
        <span className="absolute inset-0 m-auto size-2.5 rounded-full bg-brand" />
      </div>
      <span className="text-[18px] font-semibold tracking-tight">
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

  useEffect(() => {
    supabase.from("listings").select("*").eq("status", "active")
      .order("boosted", { ascending: false }).order("created_at", { ascending: false }).limit(8)
      .then(({ data }) => setItems(data ?? []));
  }, []);

  const display = items.length > 0 ? items : fallbackListings;

  function search(e: React.FormEvent) {
    e.preventDefault();
    nav({
      to: "/listings",
      search: {
        q: q || undefined,
        industry: industry || undefined,
        state: location || undefined,
      },
    });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="border-b border-border bg-white sticky top-0 z-40">
        <div className="mx-auto max-w-7xl px-4 h-16 flex items-center justify-between gap-4">
          <Logo />
          <nav className="hidden lg:flex items-center gap-8 text-[15px] text-foreground/80">
            <Link to="/listings" className="font-semibold text-foreground border-b-2 border-brand pb-5 -mb-[1px]">Buy a business</Link>
            <Link to="/sell" className="hover:text-foreground">Sell a business</Link>
            <Link to="/listings" search={{ franchise: true }} className="hover:text-foreground">Franchise</Link>
            <Link to="/pricing" className="hover:text-foreground">Pricing</Link>
            <Link to="/advice" className="hover:text-foreground">Advice & tips</Link>
          </nav>
          <div className="flex items-center gap-3">
            {user ? (
              <>
                <Link to="/dashboard" className="hidden sm:inline text-[15px] text-foreground/80 hover:text-foreground">Dashboard</Link>
                <span className="hidden sm:inline h-5 w-px bg-border" />
                <button onClick={() => signOut()} className="hidden sm:inline text-[15px] text-foreground/80 hover:text-foreground">Sign out</button>
              </>
            ) : (
              <>
                <Link to="/auth" search={{ mode: "signin" }} className="hidden sm:inline text-[15px] text-foreground/80 hover:text-foreground">Sign in</Link>
                <span className="hidden sm:inline h-5 w-px bg-border" />
                <Link to="/auth" search={{ mode: "signup" }} className="hidden sm:inline text-[15px] text-foreground/80 hover:text-foreground">Register</Link>
              </>
            )}
            <Link to="/sell" className="hidden sm:inline-flex items-center rounded-full bg-brand px-5 py-2.5 text-[14px] font-semibold text-brand-foreground hover:opacity-90">
              Sell a business
            </Link>
            <button aria-label="Menu" onClick={() => setMenuOpen((v) => !v)} className="lg:hidden p-2">
              {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div className="lg:hidden border-t border-border bg-white">
            <nav className="mx-auto max-w-7xl px-4 py-3 flex flex-col gap-2 text-[15px]">
              <Link to="/listings" onClick={() => setMenuOpen(false)} className="py-2">Buy a business</Link>
              <Link to="/sell" onClick={() => setMenuOpen(false)} className="py-2">Sell a business</Link>
              <Link to="/listings" search={{ franchise: true }} onClick={() => setMenuOpen(false)} className="py-2">Franchise</Link>
              <Link to="/pricing" onClick={() => setMenuOpen(false)} className="py-2">Pricing</Link>
              <Link to="/advice" onClick={() => setMenuOpen(false)} className="py-2">Advice & tips</Link>
              <div className="border-t border-border pt-2 mt-1 flex flex-col gap-2">
                {user ? (
                  <>
                    <Link to="/dashboard" onClick={() => setMenuOpen(false)} className="py-2">Dashboard</Link>
                    <button onClick={() => { setMenuOpen(false); signOut(); }} className="py-2 text-left">Sign out</button>
                  </>
                ) : (
                  <>
                    <Link to="/auth" search={{ mode: "signin" }} onClick={() => setMenuOpen(false)} className="py-2">Sign in</Link>
                    <Link to="/auth" search={{ mode: "signup" }} onClick={() => setMenuOpen(false)} className="py-2">Register</Link>
                  </>
                )}
                <Link to="/sell" onClick={() => setMenuOpen(false)} className="py-2 rounded-full bg-brand text-brand-foreground text-center font-semibold">Sell a business</Link>
              </div>
            </nav>
          </div>
        )}
      </header>

      {/* Search hero */}
      <section className="relative bg-navy text-navy-foreground overflow-hidden">
        <div className="absolute inset-0 opacity-[0.08] pointer-events-none" aria-hidden
          style={{ backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)", backgroundSize: "24px 24px" }} />
        <div className="absolute inset-0 bg-gradient-to-br from-brand/10 via-transparent to-accent/10 pointer-events-none" aria-hidden />
        <div className="absolute -top-24 -right-24 size-[420px] rounded-full bg-brand/25 blur-3xl pointer-events-none" aria-hidden />
        <div className="absolute -bottom-32 -left-32 size-[520px] rounded-full bg-accent/20 blur-3xl pointer-events-none" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-4 pt-12 pb-10 md:pt-16 md:pb-14">
          <div className="max-w-2xl">
            <span className="inline-block text-[11px] uppercase tracking-[0.18em] text-brand font-semibold">Australia · Marketplace</span>
            <h1 className="mt-3 text-3xl sm:text-4xl md:text-5xl font-semibold text-balance leading-[1.05]">
              Find your next business.<br className="hidden sm:block" />
              <span className="text-brand">Sell yours with confidence.</span>
            </h1>
            <p className="mt-4 text-[15px] md:text-base text-white/75 max-w-xl text-pretty">
              A calmer marketplace for buyers, private sellers and brokers. Thousands of businesses and franchises across Australia.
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
                <MapPin className="size-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={location} onChange={(e) => setLocation(e.target.value.toUpperCase())}
                  type="text" placeholder="State (NSW, VIC…)"
                  aria-label="State"
                  className="w-full h-12 rounded-lg bg-white text-foreground placeholder:text-muted-foreground pl-10 pr-3 outline-none focus:ring-2 focus:ring-brand"
                />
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

          <dl className="mt-8 grid grid-cols-3 gap-4 max-w-xl text-center md:text-left">
            {[
              ["2,400+", "active listings"],
              ["180+", "verified brokers"],
              ["$1.2B", "lifetime sales"],
            ].map(([n, l]) => (
              <div key={l as string}>
                <dt className="text-xl md:text-2xl font-semibold text-white">{n}</dt>
                <dd className="text-[11px] uppercase tracking-wider text-white/60">{l}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>


      {/* Featured brands strip */}
      <section className="border-b border-border bg-white">
        <div className="mx-auto max-w-7xl px-4 py-10">
          <div className="flex items-baseline justify-between mb-5">
            <h2 className="text-base font-semibold uppercase tracking-[0.18em] text-muted-foreground">Featured brands</h2>
            <Link to="/listings" search={{ franchise: true }} className="text-xs text-brand hover:underline">All franchises ›</Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {["Link Business", "Jamaica Blue", "Noodle Box", "JAX Tyres & Auto", "Urban Clean", "Utopia"].map((b) => (
              <div key={b} className="h-16 rounded-xl border border-border bg-white grid place-items-center text-[13px] font-semibold text-muted-foreground hover:text-foreground hover:border-foreground/30 transition">
                {b}
              </div>
            ))}
          </div>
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
            {display.map((l: any, idx: number) => {
              const inner = (
                <>
                  {l.image_url ? (
                    <div className="relative aspect-[16/10] overflow-hidden bg-muted rounded-t-xl">
                      <img src={l.image_url} alt="" loading="lazy"
                        className="absolute inset-0 size-full object-cover group-hover:scale-[1.03] transition duration-500" />
                      {l.boosted && (
                        <span className="absolute top-2 left-2 text-[10px] uppercase tracking-wider bg-brand text-brand-foreground px-2 py-1 rounded-full font-semibold shadow-sm">Boosted</span>
                      )}
                      {l.is_franchise && (
                        <span className="absolute top-2 right-2 text-[10px] uppercase tracking-wider bg-white/90 text-foreground px-2 py-1 rounded-full font-semibold shadow-sm">Franchise</span>
                      )}
                    </div>
                  ) : (
                    <div className="aspect-[16/10] warm-gradient rounded-t-xl grid place-items-center text-muted-foreground text-xs">
                      <div className="text-center">
                        <div className="size-10 rounded-full bg-white/60 grid place-items-center mx-auto mb-2">
                          <Building2 className="size-5 text-foreground/60" />
                        </div>
                        No image
                      </div>
                    </div>
                  )}
                  <div className="p-4 flex flex-col flex-1">
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      {[l.location_city, l.location_state].filter(Boolean).join(" · ") || "Australia"}
                    </div>
                    <h3 className="mt-1 font-semibold text-[15px] leading-snug group-hover:text-brand line-clamp-2">{l.title}</h3>
                    <p className="mt-2 text-sm text-muted-foreground line-clamp-2 flex-1">{l.summary}</p>
                    <div className="mt-3 pt-3 border-t border-border flex items-center justify-between">
                      <span className="font-semibold text-foreground">{l.price_label || (l.price_cents ? formatAud(l.price_cents) : "P.O.A")}</span>
                      <span className="text-xs text-brand opacity-0 group-hover:opacity-100 transition">View ›</span>
                    </div>
                  </div>
                </>
              );
              const cls = "group flex flex-col overflow-hidden rounded-2xl border border-border bg-card card-lift";
              return l.slug ? (
                <Link key={l.id ?? idx} to="/listings/$slug" params={{ slug: l.slug }} className={cls}>{inner}</Link>
              ) : (
                <Link key={l.id ?? idx} to="/listings" className={cls}>{inner}</Link>
              );
            })}
          </div>
          <div className="mt-10 text-center">
            <Link to="/listings" className="inline-flex items-center rounded-full border border-foreground/15 bg-white px-6 py-3 text-sm font-semibold hover:border-brand hover:text-brand transition">
              View all listings →
            </Link>
          </div>
        </div>
      </section>


      {/* Advice and tips */}
      <section className="bg-muted/40 border-y border-border">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <h2 className="text-2xl font-bold mb-6">Advice and tips</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Link to="/advice" className="flex items-start gap-4 rounded-2xl bg-card border border-border p-5 shadow-sm hover:shadow-lg transition">
              <div className="size-12 rounded-full bg-brand/10 text-brand grid place-items-center shrink-0"><Briefcase className="size-6" /></div>
              <div>
                <h3 className="font-bold text-lg">How to buy a business</h3>
                <p className="text-sm text-muted-foreground mt-1">Find out everything you need to know about buying a business with our ultimate guide.</p>
              </div>
            </Link>
            <Link to="/advice" className="flex items-start gap-4 rounded-2xl bg-card border border-border p-5 shadow-sm hover:shadow-lg transition">
              <div className="size-12 rounded-full bg-brand/10 text-brand grid place-items-center shrink-0"><Building2 className="size-6" /></div>
              <div>
                <h3 className="font-bold text-lg">How to sell a business</h3>
                <p className="text-sm text-muted-foreground mt-1">A complete guide to the selling process, so you can sell your own business with confidence.</p>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* Cities */}
      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <h2 className="text-2xl font-bold mb-6">View businesses close to you</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
            {cities.map((c) => {
              const stateMap: Record<string, string> = { MELBOURNE: "VIC", SYDNEY: "NSW", BRISBANE: "QLD", PERTH: "WA" };
              return (
                <Link key={c.name} to="/listings" search={{ state: stateMap[c.name] }} className="group relative block overflow-hidden rounded-xl aspect-[4/3] bg-navy">
                  <img src={c.img} alt={`Businesses for sale in ${c.name}`} loading="lazy"
                    className="absolute inset-0 size-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition" />
                  <div className="absolute inset-0 bg-gradient-to-t from-navy/90 via-navy/30 to-transparent" />
                  <span className="absolute bottom-3 left-4 right-4 text-white font-bold tracking-wider text-lg">{c.name}</span>
                </Link>
              );
            })}
          </div>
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
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mt-8 mb-3">Major cities</h3>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {majorCities.map((c) => (
              <Link key={c} to="/listings" search={{ q: c }} className="text-brand hover:underline">{c}</Link>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-navy text-navy-foreground">
        <div className="mx-auto max-w-7xl px-4 py-10 grid grid-cols-2 md:grid-cols-4 gap-8 text-sm">
          <div>
            <h4 className="font-bold mb-3">Buy</h4>
            <ul className="space-y-2 text-white/80">
              <li><Link to="/listings" className="hover:text-white">Businesses for sale</Link></li>
              <li><Link to="/listings" search={{ franchise: true }} className="hover:text-white">Franchises for sale</Link></li>
              <li><Link to="/advice" className="hover:text-white">Buying advice</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold mb-3">Sell</h4>
            <ul className="space-y-2 text-white/80">
              <li><Link to="/sell" className="hover:text-white">Sell your business</Link></li>
              <li><Link to="/pricing" className="hover:text-white">Pricing</Link></li>
              <li><Link to="/advice" className="hover:text-white">Selling advice</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold mb-3">Account</h4>
            <ul className="space-y-2 text-white/80">
              <li><Link to="/auth" search={{ mode: "signin" }} className="hover:text-white">Sign in</Link></li>
              <li><Link to="/auth" search={{ mode: "signup" }} className="hover:text-white">Register</Link></li>
              <li><Link to="/dashboard" className="hover:text-white">Dashboard</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold mb-3">About</h4>
            <ul className="space-y-2 text-white/80">
              <li><Link to="/about" className="hover:text-white">About Utopia.Broker</Link></li>
              <li><Link to="/contact" className="hover:text-white">Contact us</Link></li>
              <li><Link to="/privacy" className="hover:text-white">Privacy</Link></li>
              <li><Link to="/terms" className="hover:text-white">Terms of use</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto max-w-7xl px-4 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/70">
            <p>© {new Date().getFullYear()} Utopia.Broker. All rights reserved.</p>
            <p>Australia's #1 business for sale website.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
