import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { hreflangLinks, ogLocaleMeta } from "@/lib/i18n";
import { JsonLd, siteOrigin } from "@/components/site/JsonLd";
import { brokerDirectoryOptions } from "@/lib/broker-directory-query";
import { VerifiedBadge } from "@/components/site/VerifiedBadge";
import { Globe, MapPinned } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/brokers/")({
  loader: async ({ context }) => {
    return context.queryClient.ensureQueryData(brokerDirectoryOptions());
  },
  head: ({ loaderData }) => {
    const founding = loaderData?.mode !== "open";
    const title = founding ? "Founding brokers — Utopia.Broker" : "International business brokers directory — Utopia.Broker";
    const description = founding
      ? "We're opening Utopia.Broker to business brokers and M&A advisers worldwide. Founding brokers get a branded profile and early access to new features."
      : "Find business brokers across international markets. Browse broker profiles with contact details, service areas and live business-for-sale listings.";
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
        ...(founding ? [{ name: "robots", content: "noindex, follow" }] : []),
      ],
      links: [{ rel: "canonical", href: url }, ...hreflangLinks("/brokers")],
    };
  },
  component: BrokersPage,
});

function BrokersPage() {
  const directory = useSuspenseQuery(brokerDirectoryOptions()).data;
  const founding = directory.mode !== "open";

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {!founding && directory.brokers.length > 0 && (
        <JsonLd data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          itemListElement: directory.brokers.slice(0, 24).map((b, i) => ({
            "@type": "ListItem",
            position: i + 1,
            url: `${siteOrigin()}/brokers/${b.user_id}`,
            name: b.company_name || b.full_name || "Business broker",
          })),
        }} />
      )}
      <SiteHeader />

      {founding ? (
        <main className="mx-auto max-w-3xl px-4 py-16 w-full flex-1">
          <p className="text-sm text-muted-foreground">Utopia.Broker</p>
          <h1 className="mt-3 text-4xl font-medium tracking-tight">Founding brokers</h1>
          <p className="mt-4 text-muted-foreground leading-7">We're opening Utopia.Broker to business brokers and M&A advisers worldwide. Founding brokers get a branded profile and early access to new features.</p>
          <div className="mt-8 border border-dashed border-border bg-card p-8">
            <p className="font-medium">Broker profiles will appear here as firms join.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button asChild className="bg-brand text-brand-foreground hover:bg-brand/90">
                <Link to="/auth" search={{ mode: "signup", account: "broker", redirect: "/onboarding" }}>Create your free profile</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/demo">Try the interactive demo</Link>
              </Button>
            </div>
          </div>
        </main>
      ) : (
        <>
          <section className="bg-navy text-navy-foreground">
            <div className="mx-auto max-w-7xl px-4 py-12">
              <span className="text-[11px] uppercase tracking-[0.18em] text-brand font-semibold">Directory</span>
              <h1 className="text-3xl md:text-4xl font-semibold mt-2">Business brokers</h1>
              <p className="mt-3 text-white/75 max-w-2xl text-[15px]">
                Broker profiles on Utopia.Broker, with the listings each firm has published.
              </p>
            </div>
          </section>
          <main className="mx-auto max-w-7xl px-4 py-10 w-full flex-1">
            {directory.brokers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
                No broker profiles yet. Are you a broker?{" "}
                <Link to="/auth" search={{ mode: "signup", account: "broker", redirect: "/onboarding" }} className="text-brand hover:underline">Create your free profile</Link>.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {directory.brokers.map((b) => {
                  const name = b.company_name || b.full_name || "Broker";
                  return (
                    <Link key={b.user_id} to="/brokers/$id" params={{ id: b.user_id ?? "" }}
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
          </main>
        </>
      )}

      <SiteFooter />
    </div>
  );
}
