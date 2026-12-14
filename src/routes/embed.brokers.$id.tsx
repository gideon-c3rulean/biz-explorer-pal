import { createFileRoute, notFound } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { formatAud } from "@/lib/plans";
import { SITE_URL } from "@/lib/seo";
import { MapPin } from "lucide-react";
import { publicInventoryOrFilter } from "@/lib/public-listings";

// Minimal, chrome-free page designed to be iframed into a broker's own website.
export const Route = createFileRoute("/embed/brokers/$id")({
  loader: async ({ params }) => {
    const { data: broker, error } = await supabase
      .from("public_profiles")
      .select("user_id, full_name, company_name")
      .eq("user_id", params.id)
      .eq("account_type", "broker")
      .maybeSingle();
    if (error || !broker?.user_id) throw notFound();
    const { data: listings } = await supabase
      .from("listings")
      .select("id, slug, title, summary, image_url, price_label, price_cents, location_city, location_state, is_franchise, boosted")
      .eq("owner_id", broker.user_id)
      .eq("status", "active")
      .eq("is_confidential", false)
      .or(publicInventoryOrFilter())
      .order("boosted", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(12);
    return { broker, listings: listings ?? [] };
  },
  head: () => ({
    meta: [
      { title: "Listings — Utopia.Broker" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Browse the current business opportunities represented by this Utopia.Broker brokerage." },
      { property: "og:title", content: "Listings — Utopia.Broker" },
      { property: "og:description", content: "Browse the current business opportunities represented by this Utopia.Broker brokerage." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: BrokerEmbed,
});

function BrokerEmbed() {
  const { broker, listings } = Route.useLoaderData();
  const name = broker.company_name || broker.full_name || "Broker";

  return (
    <div className="bg-white p-3">
      {listings.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-8">No listings currently available.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(listings as Array<Record<string, any>>).map((l) => (
            <a
              key={l.id}
              href={`${SITE_URL}/listings/${l.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card hover:border-brand/50 hover:shadow-md transition"
            >
              {l.image_url ? (
                <div className="relative aspect-[16/10] overflow-hidden bg-muted">
                  <img src={l.image_url} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                  {l.boosted && <span className="absolute top-2 left-2 text-[9px] uppercase tracking-wider bg-brand text-brand-foreground px-1.5 py-0.5 rounded-full font-semibold">Featured</span>}
                </div>
              ) : (
                <div className="aspect-[16/10] warm-gradient" />
              )}
              <div className="p-3 flex flex-col flex-1">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <MapPin className="size-3" />
                  {[l.location_city, l.location_state].filter(Boolean).join(" · ") || "Location on request"}
                </div>
                <h3 className="mt-1 font-semibold text-[13px] leading-snug group-hover:text-brand line-clamp-2">{l.title}</h3>
                <div className="mt-2 pt-2 border-t border-border text-[13px] font-semibold">
                  {l.price_label || (l.price_cents ? formatAud(l.price_cents) : "P.O.A")}
                </div>
              </div>
            </a>
          ))}
        </div>
      )}
      <div className="mt-3 text-center">
        <a
          href={`${SITE_URL}/brokers/${broker.user_id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[11px] text-muted-foreground hover:text-brand"
        >
          All listings by {name} on Utopia.Broker ›
        </a>
      </div>
    </div>
  );
}
