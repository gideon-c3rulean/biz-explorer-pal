import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { ListingCard } from "@/components/site/ListingCard";
import { JsonLd, siteOrigin } from "@/components/site/JsonLd";
import { marketLocale, DEFAULT_LOCALE } from "@/lib/i18n";
import { pageMeta } from "@/lib/seo";
import { getCountry } from "@/lib/geo";
import { INDUSTRIES } from "@/lib/plans";
import { t } from "@/lib/translations";

type Sort = "newest" | "price_asc" | "price_desc";
type S = { q?: string; industry?: string; region?: string; sort?: Sort };

// Market-scoped browse — the hreflang alternate of "/listings" for this
// market. Server-rendered (loader + loaderDeps) so the listing grid is in the
// HTML for crawlers; the canonical stays parameter-free.
export const Route = createFileRoute("/$locale/listings")({
  validateSearch: (s: Record<string, unknown>): S => ({
    q: typeof s.q === "string" ? s.q : undefined,
    industry: typeof s.industry === "string" ? s.industry : undefined,
    region: typeof s.region === "string" ? s.region : undefined,
    sort: s.sort === "price_asc" || s.sort === "price_desc" ? s.sort : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ params, deps }) => {
    const locale = marketLocale(params.locale);
    if (!locale) return { items: [] };
    let query = supabase.from("listings").select("*")
      .eq("status", "active").eq("country" as any, locale.countryCode);
    if (deps.q) {
      const term = deps.q.replace(/[,()%]/g, " ").trim();
      if (term) query = query.or(`title.ilike.%${term}%,summary.ilike.%${term}%,description.ilike.%${term}%`);
    }
    if (deps.industry) query = query.eq("industry", deps.industry);
    if (deps.region) query = query.eq("location_state", deps.region);
    if (deps.sort === "price_asc") query = query.order("price_cents", { ascending: true, nullsFirst: false });
    else if (deps.sort === "price_desc") query = query.order("price_cents", { ascending: false, nullsFirst: false });
    else query = query.order("boosted", { ascending: false }).order("created_at", { ascending: false });
    // Degrade to an empty grid if the hosted DB lacks the country column.
    const { data, error } = await query.limit(60);
    return { items: error ? [] : (data ?? []) };
  },
  head: ({ params }) => {
    const locale = marketLocale(params.locale) ?? DEFAULT_LOCALE;
    const m = t(locale.language).listings;
    return pageMeta({
      title: m.title(locale.label),
      description: m.description(locale.label),
      path: "/listings",
      locale,
    });
  },
  component: MarketListings,
});

function MarketListings() {
  const { locale: code } = Route.useParams();
  const search = Route.useSearch();
  const { items } = Route.useLoaderData();
  const nav = useNavigate();
  const locale = marketLocale(code) ?? DEFAULT_LOCALE;
  const country = getCountry(locale.countryCode);
  const m = t(locale.language).listings;
  const origin = siteOrigin();

  function update(patch: Partial<S>) {
    nav({ to: "/$locale/listings", params: { locale: locale.code }, search: { ...search, ...patch } });
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {items.length > 0 && (
        <JsonLd data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          itemListElement: items.slice(0, 24).map((l: any, i: number) => ({
            "@type": "ListItem",
            position: i + 1,
            url: l.slug ? `${origin}/listings/${l.slug}` : undefined,
            name: l.title,
          })),
        }} />
      )}
      <SiteHeader />

      <section className="bg-navy text-navy-foreground">
        <div className="mx-auto max-w-7xl px-4 py-8">
          <nav aria-label="Breadcrumb" className="text-xs text-white/60 mb-3 flex items-center gap-1.5">
            <Link to="/$locale" params={{ locale: locale.code }} className="hover:text-white">{m.marketHome(locale.label)}</Link>
            <span>/</span>
            <span className="text-white/85">{m.h1(locale.label)}</span>
          </nav>
          <h1 className="text-2xl md:text-3xl font-semibold">{m.h1(locale.label)}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            <FilterSelect ariaLabel={m.allIndustries} value={search.industry ?? ""} onChange={(v) => update({ industry: v || undefined })}>
              <option value="">{m.allIndustries}</option>
              {INDUSTRIES.map((i) => <option key={i}>{i}</option>)}
            </FilterSelect>
            <FilterSelect ariaLabel={m.allRegions(country.regionLabel)} value={search.region ?? ""} onChange={(v) => update({ region: v || undefined })}>
              <option value="">{m.allRegions(country.regionLabel)}</option>
              {country.regions.map((r) => <option key={r}>{r}</option>)}
            </FilterSelect>
            <FilterSelect ariaLabel={m.sortNewest} value={search.sort ?? "newest"} onChange={(v) => update({ sort: v === "newest" ? undefined : (v as Sort) })}>
              <option value="newest">{m.sortNewest}</option>
              <option value="price_asc">{m.sortPriceAsc}</option>
              <option value="price_desc">{m.sortPriceDesc}</option>
            </FilterSelect>
            <Link
              to="/listings" search={{ country: locale.countryCode, q: search.q, industry: search.industry, state: search.region }}
              className="ml-auto text-xs text-white/70 hover:text-white underline underline-offset-4">
              {m.advancedSearch}
            </Link>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl px-4 py-8 w-full flex-1">
        <p className="text-sm text-muted-foreground">{m.results(items.length)}</p>
        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground mt-4">
            {m.empty}{" "}
            <Link to="/sell" className="text-brand hover:underline">{m.emptySell}</Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-4">
            {items.map((l: any) => <ListingCard key={l.id} listing={l} />)}
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}

function FilterSelect({ value, onChange, children, ariaLabel }: {
  value: string; onChange: (v: string) => void; children: React.ReactNode; ariaLabel: string;
}) {
  return (
    <div className="relative">
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={ariaLabel}
        className="h-9 rounded-lg bg-white/10 ring-1 ring-white/15 text-white px-3 pr-8 appearance-none outline-none focus:ring-2 focus:ring-brand [&>option]:text-foreground">
        {children}
      </select>
      <ChevronDown className="size-4 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-white/70" />
    </div>
  );
}
