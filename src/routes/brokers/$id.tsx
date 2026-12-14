import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { ListingCard } from "@/components/site/ListingCard";
import { hreflangLinks, ogLocaleMeta } from "@/lib/i18n";
import { JsonLd, siteOrigin } from "@/components/site/JsonLd";
import { VerifiedBadge } from "@/components/site/VerifiedBadge";
import { Globe } from "lucide-react";
import { BROKER_PROFILE_PAGE_SIZE, isHouseBroker } from "@/lib/broker-directory";
import { brokerDirectoryOptions } from "@/lib/broker-directory-query";
import { isDemonstrationListing, publicInventoryOrFilter } from "@/lib/public-listings";

export const Route = createFileRoute("/brokers/$id")({
  validateSearch: (search: Record<string, unknown>): { page?: number } => {
    const page = Number(search.page);
    return Number.isInteger(page) && page > 1 && page <= 2000 ? { page } : {};
  },
  loaderDeps: ({ search }) => ({ page: search.page ?? 1 }),
  loader: async ({ params, context, deps }) => {
    const directory = await context.queryClient.ensureQueryData(brokerDirectoryOptions());
    const { data: broker, error } = await supabase
      .from("public_profiles")
      .select("user_id, account_type, full_name, company_name, bio, website, logo_url, verified")
      .eq("user_id", params.id)
      .eq("account_type", "broker")
      .maybeSingle();
    if (error || !broker?.user_id) throw notFound();
    const house = isHouseBroker(broker);
    const noindex = directory.mode !== "open" || house;
    const from = (deps.page - 1) * BROKER_PROFILE_PAGE_SIZE;
    const { data: listings, count } = await supabase
      .from("listings").select("*", { count: "exact" })
      .eq("owner_id", broker.user_id).eq("status", "active").eq("is_confidential", false)
      .or(publicInventoryOrFilter())
      .order("boosted", { ascending: false }).order("created_at", { ascending: false })
      .range(from, from + BROKER_PROFILE_PAGE_SIZE - 1);
    const publicListings = (listings ?? [])
      .filter((listing) => !isDemonstrationListing(listing.description))
      .map((listing) => ({ ...listing, is_demo: false }));
    return { broker, listings: publicListings, total: count ?? 0, page: deps.page, house, noindex };
  },
  head: ({ loaderData, params }) => {
    const b = loaderData?.broker;
    const name = loaderData?.house ? "Utopia Capital (house account)" : (b?.company_name || b?.full_name || "Business broker");
    const title = `${name} — Business broker on Utopia.Broker`;
    const description = (b?.bio || `View live business-for-sale listings from ${name} on Utopia.Broker.`).slice(0, 200);
    const url = `https://utopia.broker/brokers/${params.id}`;
    const meta: Array<Record<string, string>> = [
      { title },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { property: "og:type", content: "profile" },
      ...ogLocaleMeta(),
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
    ];
    if (b?.logo_url && /^https:\/\//.test(b.logo_url)) {
      meta.push({ property: "og:image", content: b.logo_url });
      meta.push({ name: "twitter:image", content: b.logo_url });
    }
    if (loaderData?.noindex) meta.push({ name: "robots", content: "noindex, follow" });
    return { meta, links: [{ rel: "canonical", href: url }, ...hreflangLinks(`/brokers/${params.id}`)] };
  },
  component: BrokerProfile,
});

function BrokerProfile() {
  const { broker, listings, total, page, house } = Route.useLoaderData();
  const name = house ? "Utopia Capital (house account)" : (broker.company_name || broker.full_name || "Broker");
  const origin = siteOrigin();
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: origin || undefined },
      { "@type": "ListItem", position: 2, name: "Brokers", item: `${origin}/brokers` },
      { "@type": "ListItem", position: 3, name, item: `${origin}/brokers/${broker.user_id}` },
    ],
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <JsonLd data={breadcrumb} />
      <SiteHeader />

      <section className="bg-navy text-navy-foreground">
        <div className="mx-auto max-w-7xl px-4 py-10">
          <nav aria-label="Breadcrumb" className="text-xs text-white/60 mb-5 flex items-center gap-1.5">
            <Link to="/" className="hover:text-white">Home</Link>
            <span>/</span>
            <Link to="/brokers" className="hover:text-white">Brokers</Link>
            <span>/</span>
            <span className="text-white/85">{name}</span>
          </nav>
          <div className="flex items-center gap-5 flex-wrap">
            {!house && broker.logo_url ? (
              <img src={broker.logo_url} alt={`${name} logo`} className="size-20 rounded-full object-cover border-2 border-white/20" />
            ) : (
              <div className="size-20 rounded-full bg-brand text-brand-foreground grid place-items-center font-bold text-3xl">
                {name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-2xl md:text-3xl font-semibold flex items-center gap-2">
                {name}
                {!house && broker.verified && <VerifiedBadge />}
              </h1>
              <p className="text-white/70 text-sm mt-1">
                {house ? "Internal example account" : `Business broker${broker.company_name && broker.full_name ? ` · ${broker.full_name}` : ""}`} · {total} active listing{total === 1 ? "" : "s"}
              </p>
              {house && <p className="mt-3 max-w-2xl text-sm text-white/75">This profile belongs to Utopia.Broker’s house account. It is not a customer brokerage.</p>}
              <div className="mt-2 flex flex-wrap gap-4 text-sm text-white/80">
                {!house && broker.website && (
                  <a href={broker.website.startsWith("http") ? broker.website : `https://${broker.website}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-white">
                    <Globe className="size-4" />Website
                  </a>
                )}
              </div>
            </div>
          </div>
          {!house && broker.bio && <p className="mt-5 max-w-3xl text-white/75 text-[15px] leading-relaxed">{broker.bio}</p>}
        </div>
      </section>

      <main className="mx-auto max-w-7xl px-4 py-10 w-full flex-1">
        <h2 className="text-xl font-bold mb-5">Current listings</h2>
        {listings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
            No active listings right now — check back soon.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {listings.map((l) => <ListingCard key={l.id} listing={l} />)}
            </div>
            <nav aria-label="Listing pages" className="mt-8 flex items-center justify-between gap-4 text-sm">
              {page > 1 ? <Link to="/brokers/$id" params={{ id: broker.user_id ?? "" }} search={{ page: page - 1 }} className="text-brand underline">Previous page</Link> : <span />}
              <span>Page {page}</span>
              {page * BROKER_PROFILE_PAGE_SIZE < total ? <Link to="/brokers/$id" params={{ id: broker.user_id ?? "" }} search={{ page: page + 1 }} className="text-brand underline">Next page</Link> : <span />}
            </nav>
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
