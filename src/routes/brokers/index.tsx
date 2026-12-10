import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { hreflangLinks, ogLocaleMeta } from "@/lib/i18n";
import { JsonLd, siteOrigin } from "@/components/site/JsonLd";
import { Globe, MapPinned } from "lucide-react";
import { VerifiedBadge } from "@/components/site/VerifiedBadge";

export const Route = createFileRoute("/brokers/")({
  head: () => {
    const title = "International business brokers directory — Utopia.Broker";
    const description = "Find business brokers across international markets. Browse broker profiles with contact details, service areas and live business-for-sale listings.";
    const url = "https://utopia.broker/brokers";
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
      ],
      links: [{ rel: "canonical", href: url }, ...hreflangLinks("/brokers")],
    };
  },
  component: BrokersPage,
});

type BrokerRow = {
  user_id: string;
  full_name: string | null;
  company_name: string | null;
  bio: string | null;
  website: string | null;
  logo_url: string | null;
  verified: boolean;
  listingCount: number;
};

function BrokersPage() {
  const [brokers, setBrokers] = useState<BrokerRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data: profiles } = await supabase
          .from("public_profiles")
          .select("user_id, full_name, company_name, bio, website, logo_url, verified")
          .eq("account_type", "broker")
          .order("created_at", { ascending: true });
        const rows = (profiles ?? []).filter((p): p is typeof p & { user_id: string } => typeof p.user_id === "string");
        const counts: Record<string, number> = {};
        if (rows.length) {
          const { data: listings } = await supabase
            .from("listings")
            .select("owner_id")
            .eq("status", "active")
            .in("owner_id", rows.map((r) => r.user_id));
          for (const l of listings ?? []) counts[l.owner_id] = (counts[l.owner_id] ?? 0) + 1;
        }
        setBrokers(rows.map((r) => ({ ...r, verified: r.verified ?? false, listingCount: counts[r.user_id] ?? 0 })));
      } catch { /* network failure — show empty state */ }
      setLoading(false);
    })();
  }, []);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {brokers.length > 0 && (
        <JsonLd data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          itemListElement: brokers.slice(0, 24).map((b, i) => ({
            "@type": "ListItem",
            position: i + 1,
            url: `${siteOrigin()}/brokers/${b.user_id}`,
            name: b.company_name || b.full_name || "Business broker",
          })),
        }} />
      )}
      <SiteHeader />

      <section className="bg-navy text-navy-foreground">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <span className="text-[11px] uppercase tracking-[0.18em] text-brand font-semibold">Directory</span>
          <h1 className="text-3xl md:text-4xl font-semibold mt-2">Business brokers</h1>
          <p className="mt-3 text-white/75 max-w-2xl text-[15px]">
            Every broker on Utopia.Broker gets a free branded profile, live listing analytics and an enquiry pipeline —
            because a marketplace should earn its fees.
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-7xl px-4 py-10 w-full flex-1">
        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-2xl border border-border bg-card p-5 animate-pulse h-44" />
            ))}
          </div>
        ) : brokers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
            No broker profiles yet. Are you a broker?{" "}
            <Link to="/auth" search={{ mode: "signup" }} className="text-brand hover:underline">Create your free profile</Link>.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {brokers.map((b) => {
              const name = b.company_name || b.full_name || "Broker";
              return (
                <Link key={b.user_id} to="/brokers/$id" params={{ id: b.user_id }}
                  className="group rounded-2xl border border-border bg-card p-5 card-lift flex flex-col">
                  <div className="flex items-center gap-3">
                    {b.logo_url ? (
                      <img src={b.logo_url} alt={`${name} logo`} className="size-12 rounded-full object-cover border border-border" />
                    ) : (
                      <div className="size-12 rounded-full bg-navy text-white grid place-items-center font-bold text-lg">
                        {name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-semibold group-hover:text-brand">{name}</span>
                        {b.verified && <VerifiedBadge />}
                      </div>
                      {b.company_name && b.full_name && (
                        <div className="text-xs text-muted-foreground truncate">{b.full_name}</div>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground mt-3 line-clamp-2 flex-1">{b.bio || "Business broker on Utopia.Broker."}</p>
                  <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><MapPinned className="size-3.5" />{b.listingCount} active listing{b.listingCount === 1 ? "" : "s"}</span>
                    {b.website && <span className="flex items-center gap-1"><Globe className="size-3.5" />Website</span>}
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {/* Broker pitch */}
        <div className="mt-12 rounded-2xl bg-navy text-navy-foreground p-8 md:p-10 relative overflow-hidden">
          <div className="absolute -top-20 -right-20 size-72 rounded-full bg-brand/25 blur-3xl pointer-events-none" aria-hidden />
          <div className="relative max-w-2xl">
            <h2 className="text-2xl font-semibold">Brokers: stop paying for a noticeboard</h2>
            <p className="mt-2 text-white/75 text-[15px]">
              Your profile, your brand, your pipeline. Track views and enquiries per listing, export leads,
              and give vendors real reporting — all included with every plan.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/auth" search={{ mode: "signup" }} className="inline-flex items-center rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-brand-foreground hover:opacity-90">
                Create your free profile
              </Link>
              <Link to="/pricing" className="inline-flex items-center rounded-full ring-1 ring-white/25 px-6 py-2.5 text-sm font-semibold hover:bg-white/10">
                See pricing
              </Link>
            </div>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
