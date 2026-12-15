import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { INDUSTRIES } from "@/lib/plans";
import { COUNTRIES, getCountry, formatListingPrice, toStoredAmount } from "@/lib/geo";
import { Search, ChevronDown, X, BellPlus, Check } from "lucide-react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { ListingCard, ListingCardSkeleton } from "@/components/site/ListingCard";
import { JsonLd, siteOrigin } from "@/components/site/JsonLd";
import { hreflangLinks, ogLocaleMeta } from "@/lib/i18n";
import { useSuspenseQuery } from "@tanstack/react-query";
import { exampleListingsOptions, publicListingsOptions } from "@/lib/public-listings-query";
import { publicListingsSchema } from "@/lib/public-listings";
import { foundingProofOptions } from "@/lib/founding-proof-query";
import { inventoryBesideFounding } from "@/lib/founding-proof";
import { FoundingBrokersSection } from "@/components/site/FoundingBrokersSection";
import { useAuth } from "@/hooks/use-auth";
import { shouldIndexListingSearch } from '@/lib/search-indexing';

type Sort = "newest" | "price_asc" | "price_desc";
type S = {
  page?: number;
  q?: string;
  industry?: string;
  country?: string;
  state?: string;
  franchise?: boolean;
  price_min?: number;
  price_max?: number;
  sort?: Sort;
};

// Price bands as major-unit values; converted to the selected country's stored
// units and labelled in its currency. A price band only makes sense within one
// currency, so the price filters appear only once a country is chosen.
const PRICE_STEP_MAJORS = [50_000, 100_000, 250_000, 500_000, 1_000_000, 2_000_000, 5_000_000];

export const Route = createFileRoute("/listings/")({
  validateSearch: (s: Record<string, unknown>): S => ({
    page: publicListingsSchema.parse({ page: s["page"] }).page,
    q: typeof s.q === "string" ? s.q : undefined,
    industry: typeof s.industry === "string" ? s.industry : undefined,
    country: typeof s.country === "string" ? s.country : undefined,
    state: typeof s.state === "string" ? s.state : undefined,
    franchise: s.franchise === true || s.franchise === "true" ? true : undefined,
    price_min: typeof s.price_min === "number" ? s.price_min : undefined,
    price_max: typeof s.price_max === "number" ? s.price_max : undefined,
    sort: s.sort === "price_asc" || s.sort === "price_desc" ? s.sort : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(publicListingsOptions(deps)),
      context.queryClient.ensureQueryData(exampleListingsOptions()),
      context.queryClient.ensureQueryData(foundingProofOptions()),
    ]);
  },
  errorComponent: () => <main className="p-8"><h1>Listings are temporarily unavailable</h1><Link to="/">Return home</Link></main>,
  notFoundComponent: () => <main className="p-8"><h1>Listings not found</h1><Link to="/">Return home</Link></main>,
  head: ({ match }) => {
    const title = "Businesses for sale worldwide — Utopia.Broker";
    const description = "Browse businesses and franchises for sale across 9 markets. Filter by country, industry, region, price and franchise — every listing priced in its local currency.";
    const page=match.search.page??1;
    const indexable=shouldIndexListingSearch(match.search);
    const url = `https://utopia.broker/listings${indexable&&page>1?`?page=${page}`:''}`;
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
        ...(!indexable ? [{name:'robots',content:'noindex,follow'}] : []),
      ],
      links: [{ rel: "canonical", href: url }, ...hreflangLinks("/listings")],
    };
  },
  component: ListingsPage,
});

function ListingsPage() {
  const search = useSearch({ from: "/listings/" });
  const nav = useNavigate();
  const { user } = useAuth();
  const { data } = useSuspenseQuery(publicListingsOptions(search));
  const { data: examples } = useSuspenseQuery(exampleListingsOptions());
  const { data: proof } = useSuspenseQuery(foundingProofOptions());
  const { items, total } = data;
  const presentation = inventoryBesideFounding(items, proof.realListingCount);
  const unfiltered = shouldIndexListingSearch(search);
  const example = examples.find((listing) => listing.slug);
  const loading = false;
  const [q, setQ] = useState(search.q ?? "");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  useEffect(() => setQ(search.q ?? ""), [search.q]);
  useEffect(() => setSaveState("idle"), [search]);

  const selectedCountry = search.country ? getCountry(search.country) : null;

  function update(patch: Partial<S>) {
    nav({ to: "/listings", search: { ...search, ...patch, page: 1 } });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    update({ q: q || undefined });
  }

  const chips = useMemo(() => {
    const c: { label: string; clear: Partial<S> }[] = [];
    if (search.q) c.push({ label: `“${search.q}”`, clear: { q: undefined } });
    if (search.industry) c.push({ label: search.industry, clear: { industry: undefined } });
    if (search.country) c.push({ label: getCountry(search.country).name, clear: { country: undefined, state: undefined, price_min: undefined, price_max: undefined } });
    if (search.state) c.push({ label: search.state, clear: { state: undefined } });
    if (search.franchise) c.push({ label: "Franchise", clear: { franchise: undefined } });
    if (search.price_min != null) c.push({ label: `From ${formatListingPrice(search.price_min, search.country)}`, clear: { price_min: undefined } });
    if (search.price_max != null) c.push({ label: `To ${formatListingPrice(search.price_max, search.country)}`, clear: { price_max: undefined } });
    return c;
  }, [search]);

  async function saveSearch() {
    if (!user) {
      nav({ to: "/auth", search: { mode: "signin", redirect: location.pathname + location.search } as never });
      return;
    }
    setSaveState("saving");
    const name = [search.q, search.industry, search.state, search.franchise ? "Franchise" : null]
      .filter(Boolean).join(" · ") || "All businesses";
    const { error } = await (supabase as any).from("saved_searches").insert({
      user_id: user.id,
      name,
      q: search.q ?? null,
      industry: search.industry ?? null,
      state: search.state ?? null,
      franchise: search.franchise ?? null,
      price_min: search.price_min ?? null,
      price_max: search.price_max ?? null,
    });
    setSaveState(error ? "error" : "saved");
  }

  const priceFiltering = search.price_min != null || search.price_max != null;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {items.length > 0 && (
        <JsonLd data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          itemListElement: items.slice(0, 24).map((l, i) => ({
            "@type": "ListItem",
            position: i + 1,
            url: l.slug ? `${siteOrigin()}/listings/${l.slug}` : undefined,
            name: l.title,
          })),
        }} />
      )}
      <SiteHeader />

      {/* Search bar */}
      <section className="bg-background border-b border-border">
        <div className="mx-auto max-w-7xl px-4 py-6">
          <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr_auto] gap-3">
            <div className="relative">
              <Search className="size-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, summary, description…"
                aria-label="Keywords"
                className="w-full h-11 border border-border bg-card text-foreground placeholder:text-muted-foreground pl-10 pr-3 outline-none focus:border-foreground/30 transition" />
            </div>
            <SelectBox value={search.industry ?? ""} onChange={(v) => update({ industry: v || undefined })} ariaLabel="Industry">
              <option value="">All industries</option>
              {INDUSTRIES.map((i) => <option key={i}>{i}</option>)}
            </SelectBox>
            <SelectBox value={search.country ?? ""} onChange={(v) => update({ country: v || undefined, state: undefined, price_min: undefined, price_max: undefined })} ariaLabel="Country">
              <option value="">Anywhere</option>
              {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </SelectBox>
            <button className="h-11 bg-foreground px-8 text-xs font-medium uppercase tracking-[0.1em] text-background hover:bg-foreground/90 transition">
              Search
            </button>
          </form>

          {/* Secondary filters */}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            {selectedCountry && (
              <SelectBox small value={search.state ?? ""} onChange={(v) => update({ state: v || undefined })} ariaLabel={selectedCountry.regionLabel}>
                <option value="">All {selectedCountry.regionLabel.toLowerCase()}s</option>
                {selectedCountry.regions.map((s) => <option key={s}>{s}</option>)}
              </SelectBox>
            )}
            {selectedCountry && (
              <SelectBox small value={search.price_min != null ? String(search.price_min) : ""} onChange={(v) => update({ price_min: v ? Number(v) : undefined })} ariaLabel="Minimum price">
                <option value="">Min price</option>
                {PRICE_STEP_MAJORS.map((m) => { const v = toStoredAmount(m, selectedCountry.code); return <option key={m} value={v}>{formatListingPrice(v, selectedCountry.code)}+</option>; })}
              </SelectBox>
            )}
            {selectedCountry && (
              <SelectBox small value={search.price_max != null ? String(search.price_max) : ""} onChange={(v) => update({ price_max: v ? Number(v) : undefined })} ariaLabel="Maximum price">
                <option value="">Max price</option>
                {PRICE_STEP_MAJORS.map((m) => { const v = toStoredAmount(m, selectedCountry.code); return <option key={m} value={v}>Up to {formatListingPrice(v, selectedCountry.code)}</option>; })}
              </SelectBox>
            )}
            <label className="inline-flex items-center gap-2 border border-border bg-card px-3 h-9 cursor-pointer select-none">
              <input type="checkbox" checked={!!search.franchise} onChange={(e) => update({ franchise: e.target.checked || undefined })}
                className="accent-[var(--brand)]" />
              Franchises only
            </label>
            <SelectBox small value={search.sort ?? "newest"} onChange={(v) => update({ sort: v === "newest" ? undefined : (v as Sort) })} ariaLabel="Sort">
              <option value="newest">Newest first</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
            </SelectBox>
            <button type="button" onClick={saveSearch} disabled={saveState === "saving" || saveState === "saved"}
              className="ml-auto inline-flex items-center gap-1.5 border border-border bg-card px-4 h-9 hover:border-foreground/30 transition disabled:opacity-60">
              {saveState === "saved" ? <><Check className="size-4" /> Search saved</> : <><BellPlus className="size-4" /> Save this search</>}
            </button>
          </div>
          {saveState === "error" && (
            <p className="mt-2 text-xs text-red-600">Couldn't save this search right now — please try again shortly.</p>
          )}
        </div>
      </section>

      <main className="mx-auto max-w-7xl px-4 py-8 w-full flex-1">
        <div className="flex flex-wrap items-center gap-3 mb-1">
          <h1 className="text-2xl md:text-3xl font-medium tracking-tight">{search.franchise ? "Franchises for sale" : "Businesses for sale"}</h1>
          {!loading && !(items.length === 0 && unfiltered) && <span className="text-sm text-muted-foreground">{total.toLocaleString()} result{total === 1 ? "" : "s"}</span>}
        </div>
        {(chips.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 mt-2 mb-4">
            {chips.map((c) => (
              <button key={c.label} onClick={() => update(c.clear)}
                className="inline-flex items-center gap-1 border border-border bg-card text-xs font-medium px-3 py-1.5 hover:border-foreground/30 transition">
                {c.label} <X className="size-3" />
              </button>
            ))}
            <Link to="/listings" search={{}} className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4">Clear all</Link>
          </div>
        )}
        {priceFiltering && (
          <p className="text-xs text-muted-foreground mb-4">Price filters hide listings without a published asking price (P.O.A).</p>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-4">
            {Array.from({ length: 6 }).map((_, i) => <ListingCardSkeleton key={i} />)}
          </div>
        ) : presentation.items.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-4">
            {presentation.items.map((l) => <ListingCard key={l.id} listing={l} />)}
          </div>
        ) : unfiltered && !presentation.showSection ? (
          <div className="border border-dashed border-border bg-card p-12 text-center mt-4">
            <h2 className="text-xl font-medium">Live listings are being added by our founding brokers.</h2>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm">
              <Link to="/auth" search={{ mode: "signup", account: "broker", redirect: "/onboarding" }} className="inline-flex h-11 items-center bg-foreground px-5 font-medium text-background">Join as a founding broker</Link>
              {example?.slug ? (
                <Link to="/listings/$slug" params={{ slug: example.slug }} className="inline-flex h-11 items-center border border-border px-5">See an example listing</Link>
              ) : (
                <Link to="/demo" className="inline-flex h-11 items-center border border-border px-5">See an example listing</Link>
              )}
              <Link to="/demo" className="inline-flex h-11 items-center text-foreground underline underline-offset-4">Open interactive demo</Link>
            </div>
          </div>
        ) : unfiltered ? (
          <div className="border border-dashed border-border bg-card p-8 sm:p-12 text-center mt-4">
            <h2 className="text-xl font-medium">Published listings will appear in this list.</h2>
            <p className="mt-2 text-sm text-muted-foreground">Example listings are labelled and are not businesses for sale.</p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm">
              {example?.slug ? (
                <Link to="/listings/$slug" params={{ slug: example.slug }} className="inline-flex h-11 items-center border border-border px-5">See an example listing</Link>
              ) : (
                <Link to="/demo" className="inline-flex h-11 items-center border border-border px-5">See an example listing</Link>
              )}
              <Link to="/demo" className="inline-flex h-11 items-center text-foreground underline underline-offset-4">Open interactive demo</Link>
            </div>
          </div>
        ) : (
          <div className="border border-dashed border-border bg-card p-12 text-center text-sm text-muted-foreground mt-4">
            No listings match your search yet.{" "}
            <button onClick={saveSearch} className="text-foreground underline underline-offset-4">Save this search</button> and we'll keep an eye out, or{" "}
            <Link to="/sell" className="text-foreground underline underline-offset-4">list a business</Link>.
          </div>
        )}

        <nav aria-label="Listing pages" className="mt-8 flex items-center justify-between gap-4 text-sm">
          {(search.page ?? 1) > 1 ? <Link to="/listings" search={{ ...search, page: (search.page ?? 1) - 1 }} className="text-brand underline">Previous page</Link> : <span />}
          <span>Page {search.page ?? 1}</span>
          {(search.page ?? 1) * 24 < total ? <Link to="/listings" search={{ ...search, page: (search.page ?? 1) + 1 }} className="text-brand underline">Next page</Link> : <span />}
        </nav>
        {presentation.showSection && <FoundingBrokersSection dealPackCount={proof.dealPackCount} />}
        <section className="mt-12 border border-border bg-card p-6 sm:flex sm:items-center sm:justify-between sm:gap-6">
          <div>
            <p className="micro-label mb-2">For buyers</p>
            <h2 className="text-lg font-medium">Register your acquisition criteria</h2>
            <p className="mt-1 text-sm text-muted-foreground max-w-xl">
              Tell us your industry, price range and target markets. New deals are scored against your mandate and brokers can approach you directly — before the listing goes public.
            </p>
          </div>
          <Link to="/buyer-profile" className="mt-4 sm:mt-0 inline-flex h-11 shrink-0 items-center bg-foreground px-6 text-sm font-medium text-background hover:bg-foreground/90 transition">
            Set my criteria
          </Link>
        </section>
      </main>


      <SiteFooter />
    </div>
  );
}

function SelectBox({ value, onChange, children, ariaLabel, small }: {
  value: string; onChange: (v: string) => void; children: React.ReactNode; ariaLabel: string; small?: boolean;
}) {
  return (
    <div className="relative">
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={ariaLabel}
        className={small
          ? "h-9 border border-border bg-card text-foreground px-3 pr-8 appearance-none outline-none focus:border-foreground/30 transition"
          : "w-full h-11 border border-border bg-card text-foreground px-3 pr-9 appearance-none outline-none focus:border-foreground/30 transition"}>
        {children}
      </select>
      <ChevronDown className={`size-4 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-muted-foreground`} />
    </div>
  );
}
