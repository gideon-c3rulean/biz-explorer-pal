import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { publicListingsOptions } from "@/lib/public-listings-query";
import { publicListingsSchema } from "@/lib/public-listings";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { ListingCard } from "@/components/site/ListingCard";
import { JsonLd } from "@/components/site/JsonLd";
import { pageMeta, SITE_URL } from "@/lib/seo";
import { ENABLED_COUNTRIES, countrySlug, getCountryBySlug } from "@/lib/geo";
import { INDUSTRIES } from "@/lib/plans";
import { getMarketSearchContent } from "@/lib/market-search-content";
import { marketCollectionAlternates } from '@/lib/search-indexing';
import { Button } from "@/components/ui/button";
import { Globe, ArrowRight } from "lucide-react";

export const Route = createFileRoute("/businesses-for-sale/$country")({
  beforeLoad: ({ params }) => {
    if (!getCountryBySlug(params.country)) throw notFound();
  },
  validateSearch: (s: Record<string, unknown>): { page?: number } => ({ page: publicListingsSchema.parse({ page: s["page"] }).page }),
  loaderDeps: ({ search }) => ({ page: search.page ?? 1 }),
  loader: async ({ context, params, deps }) => {
    const country = getCountryBySlug(params.country);
    if (!country) throw notFound();
    const data = await context.queryClient.ensureQueryData(publicListingsOptions({ country: country.code, page: deps.page }));
    return { empty: data.items.length === 0 };
  },
  errorComponent: () => <main className="p-8"><h1>Listings are temporarily unavailable</h1><Link to="/listings">Browse all markets</Link></main>,
  notFoundComponent: () => <main className="p-8"><h1>Market not found</h1><Link to="/listings">Browse all markets</Link></main>,
  head: ({ params, match, loaderData }) => {
    const c = getCountryBySlug(params.country);
    if (!c) return {};
    const path = `/businesses-for-sale/${countrySlug(c)}`;
    const head = pageMeta({
      title: `Businesses for sale in ${c.name} — Utopia.Broker`,
      description: `Browse businesses and franchises for sale in ${c.name}. Filter by industry, ${c.regionLabel.toLowerCase()} and price — every listing priced in ${c.currency} with direct contact to the seller or broker.`,
      path: (match.search.page ?? 1) > 1 ? `${path}?page=${match.search.page}` : path,
    });
    return {
      ...head,
      meta: [...head.meta.filter(meta => meta['property'] !== 'og:locale' && meta['property'] !== 'og:locale:alternate'), { property: 'og:locale', content: `en_${c.code}` }, ...(loaderData?.empty ? [{name:'robots',content:'noindex,follow'}] : [])],
      links: [...head.links.filter(link => link['rel'] !== 'alternate'), ...marketCollectionAlternates(match.search.page ?? 1)],
    };
  },
  component: MarketPage,
});

function MarketPage() {
  const { country } = Route.useParams();
  const c = getCountryBySlug(country);
  const page = Route.useSearch().page ?? 1;
  const { data } = useSuspenseQuery(publicListingsOptions({ country: c?.code, page }));
  if (!c) return null;
  const { items, total } = data;
  const path = `/businesses-for-sale/${countrySlug(c)}`;
  const marketContent = getMarketSearchContent(c.code);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteHeader />
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL + "/" },
              { "@type": "ListItem", position: 2, name: "Businesses for sale", item: SITE_URL + "/listings" },
              { "@type": "ListItem", position: 3, name: c.name, item: SITE_URL + path },
            ],
          },
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: `Businesses for sale in ${c.name}`,
            url: SITE_URL + path,
            about: { "@type": "Country", name: c.name },
          },
        ]}
      />

      <main className="flex-1">
        <section className="bg-navy text-navy-foreground">
          <div className="mx-auto max-w-7xl px-4 py-12">
            <span className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-brand font-semibold">
              <Globe className="size-3.5" /> {c.code} market · {c.currency}
            </span>
            <h1 className="mt-3 text-3xl md:text-4xl font-semibold text-balance">
              Businesses for sale in {c.name}
            </h1>
            <p className="mt-3 text-navy-foreground/75 max-w-2xl text-[15px] text-pretty">
              {total === 0
                ? `Live listings in ${c.name} are being added by brokers. Prices in ${c.currency}, regions by ${c.regionLabel.toLowerCase()}.`
                : `${total.toLocaleString()} public listings across ${c.name}. Prices in ${c.currency}, regions by ${c.regionLabel.toLowerCase()}, and enquiries that go straight to the seller.`}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/listings"
                search={{ country: c.code }}
                className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 text-sm font-semibold text-brand-foreground hover:opacity-90"
              >
                Search {c.name} listings <ArrowRight className="size-4" />
              </Link>
              <Link
                to="/sell"
                className="inline-flex items-center rounded-full border border-navy-foreground/25 px-6 py-3 text-sm font-semibold hover:bg-navy-foreground/10"
              >
                Sell a business in {c.name}
              </Link>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-12">
          <div className="flex items-end justify-between gap-4 mb-6">
            <h2 className="text-2xl font-semibold">Latest {c.name} opportunities</h2>
            <Link to="/listings" search={{ country: c.code }} className="text-sm text-brand hover:underline shrink-0">
              View all ›
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {items.map((l) => <ListingCard key={l.id} listing={l} />)}
          </div>
          {items.length === 0 && (
            <p className="text-muted-foreground">Live listings are being added by brokers in this market.</p>
          )}
          <nav aria-label="Listing pages" className="mt-8 flex items-center justify-between gap-4 text-sm">
            {page > 1 ? <Link to="/businesses-for-sale/$country" params={{ country }} search={{ page: page - 1 }} className="text-brand underline">Previous page</Link> : <span />}
            <span>Page {page}</span>
            {page * 24 < total ? <Link to="/businesses-for-sale/$country" params={{ country }} search={{ page: page + 1 }} className="text-brand underline">Next page</Link> : <span />}
          </nav>
        </section>

        <section className="bg-muted/40 border-y border-border">
          <div className="mx-auto max-w-7xl px-4 py-12 grid md:grid-cols-2 gap-10">
            <div>
              <h2 className="text-lg font-semibold mb-3">Browse {c.name} by industry</h2>
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                {INDUSTRIES.map((i) => (
                  <Link
                    key={i}
                    to="/listings"
                    search={{ country: c.code, industry: i }}
                    className="text-brand hover:underline"
                  >
                    {i}
                  </Link>
                ))}
              </div>
            </div>
            <div>
              <h2 className="text-lg font-semibold mb-3">
                Browse {c.name} by {c.regionLabel.toLowerCase()}
              </h2>
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                {c.regions.map((r) => (
                  <Link
                    key={r}
                    to="/listings"
                    search={{ country: c.code, state: r }}
                    className="text-brand hover:underline"
                  >
                    {r}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        {marketContent && (
          <section className="border-b border-border">
            <div className="mx-auto max-w-7xl px-4 py-12 grid gap-10 md:grid-cols-2">
              <div>
                <h2 className="text-xl font-semibold">{marketContent.title}</h2>
                <p className="mt-4 text-sm leading-7 text-muted-foreground">{marketContent.buyer}</p>
                <p className="mt-3 text-sm leading-7 text-muted-foreground">Confirm availability and financial information directly with the seller or broker of any listing.</p>
                <Link to="/buyer-profile" className="mt-4 inline-block text-sm text-brand underline underline-offset-4">Set your acquisition criteria</Link>
              </div>
              <div>
                <h2 className="text-xl font-semibold">For business brokers in {c.name}</h2>
                <p className="mt-4 text-sm leading-7 text-muted-foreground">{marketContent.broker}</p>
                <p className="mt-3 text-sm leading-7 text-muted-foreground">Explore the workflow with fictional examples before using your own records. Review all AI-generated figures and documents before sending them to a buyer.</p>
                <Button asChild className="mt-5"><Link to="/demo">Try the broker software demo</Link></Button>
              </div>
            </div>
          </section>
        )}
        <section className="mx-auto max-w-7xl px-4 py-12">
          <h2 className="text-lg font-semibold mb-4">Other markets</h2>
          <div className="flex flex-wrap gap-3 text-sm">
            {ENABLED_COUNTRIES.filter((o) => o.code !== c.code).map((o) => (
              <Link
                key={o.code}
                to="/businesses-for-sale/$country"
                params={{ country: countrySlug(o) }}
                className="rounded-full border border-border bg-card px-4 py-2 hover:border-brand"
              >
                {o.name}
              </Link>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
