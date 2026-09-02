import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { ListingCard, ListingCardSkeleton } from "@/components/site/ListingCard";
import { JsonLd } from "@/components/site/JsonLd";
import { pageMeta, SITE_URL } from "@/lib/seo";
import { ENABLED_COUNTRIES, countrySlug, getCountryBySlug, type Country } from "@/lib/geo";
import { INDUSTRIES } from "@/lib/plans";
import { Globe, ArrowRight } from "lucide-react";

export const Route = createFileRoute("/businesses-for-sale/$country")({
  beforeLoad: ({ params }) => {
    if (!getCountryBySlug(params.country)) throw notFound();
  },
  head: ({ params }) => {
    const c = getCountryBySlug(params.country);
    if (!c) return {};
    const path = `/businesses-for-sale/${countrySlug(c)}`;
    return pageMeta({
      title: `Businesses for sale in ${c.name} — Utopia.Broker`,
      description: `Browse businesses and franchises for sale in ${c.name}. Filter by industry, ${c.regionLabel.toLowerCase()} and price — every listing priced in ${c.currency} with direct contact to the seller or broker.`,
      path,
    });
  },
  component: MarketPage,
});

function MarketPage() {
  const { country } = Route.useParams();
  const c = getCountryBySlug(country) as Country;
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    supabase
      .from("listings")
      .select("*", { count: "exact" })
      .eq("status", "active")
      .eq("country", c.code)
      .order("boosted", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(24)
      .then(({ data, count }) => {
        if (!alive) return;
        setItems(data ?? []);
        setTotal(count ?? null);
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [c.code]);

  const path = `/businesses-for-sale/${countrySlug(c)}`;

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
            <p className="mt-3 text-white/75 max-w-2xl text-[15px] text-pretty">
              {total !== null ? `${total.toLocaleString()} live listings` : "Live listings"} from private
              sellers and verified brokers across {c.name}. Prices in {c.currency}, regions by{" "}
              {c.regionLabel.toLowerCase()}, and enquiries that go straight to the seller.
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
                className="inline-flex items-center rounded-full border border-white/25 px-6 py-3 text-sm font-semibold hover:bg-white/10"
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
            {loading
              ? Array.from({ length: 8 }).map((_, i) => <ListingCardSkeleton key={i} />)
              : items.map((l) => <ListingCard key={l.id} listing={l} />)}
          </div>
          {!loading && items.length === 0 && (
            <p className="text-muted-foreground">No live listings in this market yet — check back soon.</p>
          )}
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
