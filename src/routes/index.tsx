import { createFileRoute } from "@tanstack/react-router";
import { Search, MapPin, ChevronDown, Menu, Briefcase, Building2 } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SEEK Business - Business & Franchise for Sale" },
      { name: "description", content: "Find businesses and franchises for sale across Australia. Browse thousands of listings by industry and location." },
    ],
  }),
  component: Index,
});

const listings = [
  {
    title: "Full-service Marketing Agency in the Illawarra Region",
    broker: "Link Business Sydney",
    location: "Regional NSW",
    price: "$290,000 + SAV",
    type: "Business",
    desc: "Premier Full-Service Marketing Agency in the Illawarra Region.",
    img: "https://images.seekbusiness.com.au/client/original/24085/260x195/e8d91bf1-c20c-433c-80a6-9547adee6b06.jpg",
  },
  {
    title: "Sydney North After-Hours Office Cleaning — $5–10K/mth GUARANTEED CLIENTS",
    broker: "Urban Clean",
    location: "Sydney - Greater",
    price: "$19,750 - $32,700",
    type: "Franchise New",
    desc: "Earn great after-hours income without leaving your day job. Flexible work, strong demand, and guaranteed initial contracts.",
    img: "https://images.seekbusiness.com.au/client/original/12508/260x195/5702add2-fc89-48c2-b9e4-3a79750fc10e.jpg",
  },
  {
    title: "Turnkey Premium Fishing, Whale Watching, Cruise Business — MV Captain Wave 39",
    broker: "Private Seller",
    location: "Sydney - Greater",
    price: "$450,000 - $500,000",
    type: "Business",
    desc: "Purpose Built to AMSA requirements. NSW 2C / 2D / 3C Survey. Accommodation for 6. Turnkey, ready to bring in income.",
    img: "https://images.seekbusiness.com.au/client/original/81877/260x195/aa34f521-d63e-456e-820f-1fa79ed79efc.jpg",
  },
  {
    title: "UNDER OFFER Support Coordination Provider, 330 Active Participants",
    broker: "LINK VIC TAS GROUP",
    location: "Geelong, VIC 3220",
    price: "P.O.A",
    type: "Business",
    desc: "Profitable NDIS-registered provider with 330 active participants and a stable, experienced team.",
    img: "https://images.seekbusiness.com.au/client/original/3739/260x195/dd86d974-cff7-4b7f-af98-c97659a70e94.jpg",
  },
  {
    title: "Tyres & Automotive Services. Your Experts in Automotive Franchising for 75 Years",
    broker: "JAX Tyres & Auto",
    location: "Edwardstown, SA 5039",
    price: "P.O.A",
    type: "Franchise Resale",
    desc: "Drive your future to success with JAX Tyres & Auto! Exciting franchise opportunity in Edwardstown, South Australia.",
    img: "https://images.seekbusiness.com.au/client/original/20170/260x195/60b24e21-0dac-4c54-9c4c-78c4245a8cda.jpg",
  },
  {
    title: "An existing Jamaica Blue café is now available in Noosa Civic Shopping Centre",
    broker: "Jamaica Blue",
    location: "Noosa Heads, QLD 4567",
    price: "P.O.A",
    type: "Franchise New",
    desc: "An existing Jamaica Blue cafe business opportunity is now available at Noosa Civic Shopping Centre, QLD.",
    img: "https://images.seekbusiness.com.au/client/original/1270/260x195/dfc9e947-140f-442f-89d2-04b6dd7690f8.jpg",
  },
  {
    title: "Noodle Box Franchise Street Food — Northern Beaches, Sydney NSW",
    broker: "Noodle Box",
    location: "Sydney - Greater",
    price: "$300,000 - $450,000",
    type: "Franchise New",
    desc: "Founded in 1996. 100+ stores nationally. Two virtual brands included. Full training, marketing and ongoing support.",
    img: "https://images.seekbusiness.com.au/client/original/7372/260x195/d5e5f1da-f027-4237-88de-89a72a205e89.jpg",
  },
  {
    title: "Premium Architectural Product Business",
    broker: "Private Seller",
    location: "Sydney - Greater",
    price: "$2,500,000",
    type: "Business",
    desc: "Acquire a well established, trusted source for some of the world's leading architectural product brands.",
    img: "https://images.seekbusiness.com.au/images/260x195/noimage.jpg",
  },
];

const cities = [
  { name: "MELBOURNE", img: "https://www.seekbusiness.com.au/images/melbourne.png" },
  { name: "SYDNEY", img: "https://www.seekbusiness.com.au/images/sydney.png" },
  { name: "BRISBANE", img: "https://www.seekbusiness.com.au/images/brisbane.png" },
  { name: "PERTH", img: "https://www.seekbusiness.com.au/images/perth.png" },
];

const industries = [
  "Food & Drink", "Health, Beauty & Fitness", "Retail", "Commercial Services",
  "Personal Services", "Cleaning & Maintenance", "Miscellaneous", "Accommodation, Tourism & Leisure",
];

const subIndustries = [
  "Catering & Events", "Coffee, Cafes & Restaurants", "Pubs, Bars & Clubs", "Takeaway & Casual Dining",
  "Vending", "Hair, Beauty & Spa", "Health & Medical", "Sport, Fitness & Adventure",
  "Books, Stationery & DVDs", "Convenience, Grocery & Liquor", "Discount & Variety Stores", "Fashion",
  "Gifts & Florists", "Homewares & furniture", "Newsagency, Lottery & Post Office", "Specialty retail",
  "Agriculture & Primary services", "Automotive & Marine", "Building & Construction", "Business services",
  "Manufacturing, Wholesale & Distribution", "Safety & Security", "Telecommunications & Internet", "Transport & Storage",
  "Aged Care & Retirement", "Children's products & services", "Education, Coaching & Training", "Mortgage & Finance",
  "Pet products & services", "Real Estate & Property", "Cleaning", "Garden, pool & outdoor maintenance",
  "Handymen & Home services", "Green & Eco friendly", "Master Franchises", "Entertainment & Amusement",
];

const majorCities = ["Sydney", "Melbourne", "Brisbane", "Perth", "Adelaide", "Canberra", "Hobart", "Darwin", "Sunshine Coast", "Gold Coast"];

function Logo() {
  return (
    <div className="flex items-center gap-2 select-none">
      <div className="size-7 rounded-full bg-navy grid grid-cols-3 gap-[2px] p-1">
        {Array.from({ length: 9 }).map((_, i) => (
          <span key={i} className="rounded-full bg-white/90" />
        ))}
      </div>
      <span className="text-[22px] font-bold tracking-tight">
        <span className="text-navy">seek</span>
        <span className="text-brand">business</span>
      </span>
    </div>
  );
}

function Index() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="border-b border-border bg-white sticky top-0 z-40">
        <div className="mx-auto max-w-7xl px-4 h-16 flex items-center justify-between gap-4">
          <Logo />
          <nav className="hidden lg:flex items-center gap-8 text-[15px] text-foreground/80">
            <a href="#" className="font-semibold text-foreground border-b-2 border-brand pb-5 -mb-[1px]">Buy a business</a>
            <a href="#" className="hover:text-foreground">Sell a business</a>
            <a href="#" className="hover:text-foreground">Franchise</a>
            <a href="#" className="hover:text-foreground">Find brokers</a>
            <a href="#" className="hover:text-foreground">Advice & tips</a>
          </nav>
          <div className="flex items-center gap-3">
            <a href="#" className="hidden sm:inline text-[15px] text-foreground/80 hover:text-foreground">Sign in</a>
            <span className="hidden sm:inline h-5 w-px bg-border" />
            <a href="#" className="hidden sm:inline text-[15px] text-foreground/80 hover:text-foreground">Register</a>
            <a href="#" className="inline-flex items-center rounded-sm bg-brand px-4 py-2 text-[14px] font-semibold text-brand-foreground hover:opacity-90">
              Sell a business
            </a>
            <button className="lg:hidden p-2"><Menu className="size-5" /></button>
          </div>
        </div>
      </header>

      {/* Search hero */}
      <section className="bg-navy text-navy-foreground">
        <div className="mx-auto max-w-6xl px-4 py-8 md:py-10">
          <h1 className="sr-only">Perform a business search</h1>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-semibold mb-2">What</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Enter keywords"
                    className="w-full h-11 rounded-sm bg-white text-foreground placeholder:text-muted-foreground px-3 pr-9 outline-none focus:ring-2 focus:ring-brand"
                  />
                  <Search className="size-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
                <div className="relative">
                  <select className="w-full h-11 rounded-sm bg-white text-foreground px-3 pr-9 appearance-none outline-none focus:ring-2 focus:ring-brand">
                    <option>Industries</option>
                    {industries.map((i) => <option key={i}>{i}</option>)}
                  </select>
                  <ChevronDown className="size-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-2">Where</label>
              <div className="grid grid-cols-[1fr_110px_auto] gap-3">
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Location"
                    className="w-full h-11 rounded-sm bg-white text-foreground placeholder:text-muted-foreground px-3 pr-9 outline-none focus:ring-2 focus:ring-brand"
                  />
                  <MapPin className="size-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
                <div className="relative">
                  <select className="w-full h-11 rounded-sm bg-white text-foreground px-3 pr-7 appearance-none outline-none focus:ring-2 focus:ring-brand">
                    {["0km", "5km", "10km", "20km", "50km"].map((r) => <option key={r}>{r}</option>)}
                  </select>
                  <ChevronDown className="size-4 text-muted-foreground absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                <button className="h-11 rounded-sm bg-brand px-6 font-bold tracking-wide text-brand-foreground hover:opacity-90">
                  SEEK
                </button>
              </div>
              <a href="#" className="inline-block mt-3 text-sm text-white/90 hover:text-white underline-offset-2 hover:underline">
                Or online businesses ›
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Featured brands strip */}
      <section className="border-b border-border bg-white">
        <div className="mx-auto max-w-7xl px-4 py-10">
          <h2 className="text-xl font-bold mb-6">Featured brands</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-6 items-center">
            {["Link Business", "Jamaica Blue", "Noodle Box", "JAX Tyres & Auto", "Urban Clean", "SEEK"].map((b) => (
              <div key={b} className="h-16 rounded border border-border bg-muted/40 grid place-items-center text-sm font-semibold text-muted-foreground">
                {b}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Recommended listings */}
      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <h2 className="text-2xl font-bold mb-6">Recommended listings</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {listings.map((l) => (
              <a
                key={l.title}
                href="#"
                className="group flex gap-4 rounded-md border border-border bg-card p-4 hover:shadow-md hover:border-brand/40 transition"
              >
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-[15px] leading-snug group-hover:text-brand line-clamp-2">
                    {l.title}
                  </h3>
                  <p className="text-sm text-muted-foreground mt-1">{l.broker}</p>
                  <ul className="mt-3 text-sm text-foreground/80 space-y-0.5">
                    <li>• {l.location}</li>
                    <li>• {l.price}</li>
                    <li>• {l.type}</li>
                  </ul>
                  <p className="mt-3 text-sm text-foreground/70 line-clamp-2">{l.desc}</p>
                </div>
                <img
                  src={l.img}
                  alt={l.title}
                  loading="lazy"
                  className="w-32 sm:w-40 h-28 sm:h-32 object-cover rounded shrink-0 bg-muted"
                />
              </a>
            ))}
          </div>
          <div className="mt-8 text-center">
            <a href="#" className="inline-flex items-center rounded-sm border border-brand px-6 py-2.5 text-sm font-semibold text-brand hover:bg-brand hover:text-brand-foreground transition">
              View all listings
            </a>
          </div>
        </div>
      </section>

      {/* Advice and tips */}
      <section className="bg-muted/40 border-y border-border">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <h2 className="text-2xl font-bold mb-6">Advice and tips</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <a href="#" className="flex items-start gap-4 rounded-md bg-card border border-border p-5 hover:shadow-md transition">
              <div className="size-12 rounded-full bg-brand/10 text-brand grid place-items-center shrink-0">
                <Briefcase className="size-6" />
              </div>
              <div>
                <h3 className="font-bold text-lg">How to buy a business</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  Find out everything you need to know about buying a business with our ultimate guide.
                </p>
              </div>
            </a>
            <a href="#" className="flex items-start gap-4 rounded-md bg-card border border-border p-5 hover:shadow-md transition">
              <div className="size-12 rounded-full bg-brand/10 text-brand grid place-items-center shrink-0">
                <Building2 className="size-6" />
              </div>
              <div>
                <h3 className="font-bold text-lg">How to sell a business</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  A complete guide to the selling process, so you can sell your own business with confidence.
                </p>
              </div>
            </a>
          </div>
        </div>
      </section>

      {/* View businesses close to you */}
      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <h2 className="text-2xl font-bold mb-6">View businesses close to you</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
            {cities.map((c) => (
              <a key={c.name} href="#" className="group relative block overflow-hidden rounded-md aspect-[4/3] bg-navy">
                <img src={c.img} alt={`Businesses for sale in ${c.name}`} loading="lazy"
                  className="absolute inset-0 size-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition" />
                <div className="absolute inset-0 bg-gradient-to-t from-navy/90 via-navy/30 to-transparent" />
                <span className="absolute bottom-3 left-4 right-4 text-white font-bold tracking-wider text-lg">
                  {c.name}
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Buying and selling help */}
      <section className="bg-muted/40 border-y border-border">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <h2 className="text-2xl font-bold mb-6">Buying and selling help</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <a href="#" className="rounded-md bg-card border border-border overflow-hidden hover:shadow-md transition">
              <div className="h-40 bg-gradient-to-br from-brand to-navy" />
              <div className="p-5">
                <h3 className="font-bold text-lg">Selling your business?</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  We have all the guidance and tools you'll need to sell your business.
                </p>
              </div>
            </a>
            <a href="#" className="rounded-md bg-card border border-border overflow-hidden hover:shadow-md transition">
              <div className="h-40 bg-gradient-to-br from-navy to-brand" />
              <div className="p-5">
                <h3 className="font-bold text-lg">Thinking of buying a business?</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  Find the information you need with our handy business resources.
                </p>
              </div>
            </a>
          </div>
        </div>
      </section>

      {/* Quick links / Browse by */}
      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <h2 className="text-2xl font-bold mb-2">Quick links</h2>
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mt-6 mb-3">Browse by industry</h3>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm mb-4">
            {industries.map((i) => (
              <a key={i} href="#" className="text-brand hover:underline">{i}</a>
            ))}
            <a href="#" className="text-foreground/70 hover:underline italic">View all industries</a>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground border-t border-border pt-4">
            {subIndustries.map((i) => (
              <a key={i} href="#" className="hover:text-brand hover:underline">{i}</a>
            ))}
          </div>

          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mt-8 mb-3">Major cities</h3>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {majorCities.map((c) => (
              <a key={c} href="#" className="text-brand hover:underline">{c}</a>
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
              <li><a href="#" className="hover:text-white">Businesses for sale</a></li>
              <li><a href="#" className="hover:text-white">Franchises for sale</a></li>
              <li><a href="#" className="hover:text-white">Online businesses</a></li>
              <li><a href="#" className="hover:text-white">Browse by industry</a></li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold mb-3">Sell</h4>
            <ul className="space-y-2 text-white/80">
              <li><a href="#" className="hover:text-white">Sell your business</a></li>
              <li><a href="#" className="hover:text-white">Pricing</a></li>
              <li><a href="#" className="hover:text-white">Find a broker</a></li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold mb-3">Resources</h4>
            <ul className="space-y-2 text-white/80">
              <li><a href="#" className="hover:text-white">Advice & tips</a></li>
              <li><a href="#" className="hover:text-white">Buying a business</a></li>
              <li><a href="#" className="hover:text-white">Selling a business</a></li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold mb-3">About</h4>
            <ul className="space-y-2 text-white/80">
              <li><a href="#" className="hover:text-white">About SEEK Business</a></li>
              <li><a href="#" className="hover:text-white">Contact us</a></li>
              <li><a href="#" className="hover:text-white">Privacy</a></li>
              <li><a href="#" className="hover:text-white">Terms of use</a></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto max-w-7xl px-4 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/70">
            <p>© {new Date().getFullYear()} SEEK Business. All rights reserved.</p>
            <p>Australia's #1 business for sale website.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
