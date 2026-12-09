import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { ListingCard } from "@/components/site/ListingCard";
import { hreflangLinks, ogLocaleMeta } from "@/lib/i18n";
import { JsonLd, siteOrigin } from "@/components/site/JsonLd";
import { BadgeCheck, Globe, Phone } from "lucide-react";

export const Route = createFileRoute("/brokers/$id")({
  loader: async ({ params }) => {
    const { data: broker, error } = await supabase
      .from("profiles")
      .select("user_id, account_type, full_name, company_name, phone, bio, website, logo_url")
      .eq("user_id", params.id)
      .eq("account_type", "broker")
      .maybeSingle();
    if (error || !broker) throw notFound();
    const { data: listings } = await supabase
      .from("listings").select("*")
      .eq("owner_id", broker.user_id).eq("status", "active")
      .order("boosted", { ascending: false }).order("created_at", { ascending: false });
    return { broker, listings: listings ?? [] };
  },
  head: ({ loaderData, params }) => {
    const b = loaderData?.broker;
    const name = b?.company_name || b?.full_name || "Business broker";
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
    return { meta, links: [{ rel: "canonical", href: url }, ...hreflangLinks(`/brokers/${params.id}`)] };
  },
  component: BrokerProfile,
});

function BrokerProfile() {
  const { broker, listings } = Route.useLoaderData();
  const name = broker.company_name || broker.full_name || "Broker";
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
            {broker.logo_url ? (
              <img src={broker.logo_url} alt={`${name} logo`} className="size-20 rounded-full object-cover border-2 border-white/20" />
            ) : (
              <div className="size-20 rounded-full bg-brand text-brand-foreground grid place-items-center font-bold text-3xl">
                {name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-2xl md:text-3xl font-semibold flex items-center gap-2">
                {name} <BadgeCheck className="size-6 text-brand shrink-0" />
              </h1>
              <p className="text-white/70 text-sm mt-1">
                Business broker{broker.company_name && broker.full_name ? ` · ${broker.full_name}` : ""} · {listings.length} active listing{listings.length === 1 ? "" : "s"}
              </p>
              <div className="mt-2 flex flex-wrap gap-4 text-sm text-white/80">
                {broker.phone && (
                  <a href={`tel:${broker.phone}`} className="flex items-center gap-1.5 hover:text-white"><Phone className="size-4" />{broker.phone}</a>
                )}
                {broker.website && (
                  <a href={broker.website.startsWith("http") ? broker.website : `https://${broker.website}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-white">
                    <Globe className="size-4" />Website
                  </a>
                )}
              </div>
            </div>
          </div>
          {broker.bio && <p className="mt-5 max-w-3xl text-white/75 text-[15px] leading-relaxed">{broker.bio}</p>}
        </div>
      </section>

      <main className="mx-auto max-w-7xl px-4 py-10 w-full flex-1">
        <h2 className="text-xl font-bold mb-5">Current listings</h2>
        {listings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
            No active listings right now — check back soon.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {listings.map((l: any) => <ListingCard key={l.id} listing={l} />)}
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
