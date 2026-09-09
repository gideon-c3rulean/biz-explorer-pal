import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { BRAND_FIELDS, contrastOn, type Brand } from "@/lib/brand";
import { ListingCard, type ListingCardData } from "@/components/site/ListingCard";
import { Mail, Phone, Globe, MapPin } from "lucide-react";

type Data = { brand: Brand; listings: ListingCardData[] };

async function loadFirm(slug: string): Promise<Data> {
  const { data: brand } = await supabase
    .from("firm_branding")
    .select(BRAND_FIELDS)
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();
  if (!brand) throw notFound();

  const { data: listings } = await supabase
    .from("listings")
    .select(
      "id, slug, title, summary, image_url, price_label, price_cents, revenue_cents, ebitda_cents, industry, location_city, location_state, country, is_franchise, is_confidential, boosted",
    )
    .eq("owner_id", (brand as Brand).user_id)
    .eq("status", "active")
    .order("boosted", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(60);

  return { brand: brand as Brand, listings: (listings ?? []) as ListingCardData[] };
}

export const Route = createFileRoute("/firm/$slug")({
  loader: ({ params }) => loadFirm(params.slug),
  head: ({ loaderData }) => {
    const name = loaderData?.brand.firm_name ?? "Businesses for sale";
    const desc =
      loaderData?.brand.tagline ??
      `Confidential business sale opportunities represented by ${name}. Browse current mandates and enquire directly.`;
    return {
      meta: [
        { title: `${name} — Businesses for sale`.slice(0, 60) },
        { name: "description", content: desc.slice(0, 158) },
        { property: "og:title", content: `${name} — Businesses for sale` },
        { property: "og:description", content: desc.slice(0, 158) },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: FirmPage,
});

function FirmPage() {
  const { brand, listings } = Route.useLoaderData();
  const color = brand.primary_color || "#48bbed";
  const onColor = contrastOn(color);

  const contacts = [
    brand.contact_email && { icon: Mail, label: brand.contact_email, href: `mailto:${brand.contact_email}` },
    brand.phone && { icon: Phone, label: brand.phone, href: `tel:${brand.phone.replace(/\s+/g, "")}` },
    brand.website && {
      icon: Globe,
      label: brand.website.replace(/^https?:\/\//, ""),
      href: brand.website.startsWith("http") ? brand.website : `https://${brand.website}`,
    },
    brand.address && { icon: MapPin, label: brand.address, href: null },
  ].filter(Boolean) as { icon: typeof Mail; label: string; href: string | null }[];

  return (
    <div className="min-h-screen bg-background flex flex-col" style={{ ["--firm" as string]: color }}>
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5">
          {brand.logo_url ? (
            <img src={brand.logo_url} alt={brand.firm_name} className="h-9 w-auto object-contain" />
          ) : (
            <span className="text-[13px] tracking-[0.18em] uppercase">{brand.firm_name}</span>
          )}
          {brand.contact_email && (
            <a
              href={`mailto:${brand.contact_email}`}
              className="px-4 py-2 text-sm"
              style={{ background: color, color: onColor }}
            >
              Contact us
            </a>
          )}
        </div>
      </header>

      <main className="flex-1">
        <section className="border-b border-border">
          <div className="mx-auto max-w-6xl px-4 py-14">
            <div className="h-[3px] w-12" style={{ background: color }} />
            <h1 className="mt-6 text-3xl md:text-5xl font-medium tracking-tight leading-[1.05]">{brand.firm_name}</h1>
            {brand.tagline && <p className="mt-4 max-w-2xl text-lg text-muted-foreground">{brand.tagline}</p>}
            {brand.about && <p className="mt-6 max-w-3xl text-[15px] leading-7 text-muted-foreground">{brand.about}</p>}
            {contacts.length > 0 && (
              <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                {contacts.map((c) => {
                  const Icon = c.icon;
                  const inner = (
                    <span className="inline-flex items-center gap-2">
                      <Icon className="size-4" style={{ color }} /> {c.label}
                    </span>
                  );
                  return c.href ? (
                    <a key={c.label} href={c.href} className="hover:underline underline-offset-4">
                      {inner}
                    </a>
                  ) : (
                    <span key={c.label} className="text-muted-foreground">
                      {inner}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-12">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-medium tracking-tight">Current opportunities</h2>
            <span className="text-xs tracking-[0.14em] uppercase text-muted-foreground">
              {listings.length} {listings.length === 1 ? "mandate" : "mandates"}
            </span>
          </div>

          {listings.length === 0 ? (
            <p className="mt-8 border border-border bg-card p-8 text-sm text-muted-foreground">
              No opportunities are being publicly marketed right now.
              {brand.contact_email && (
                <>
                  {" "}
                  <a href={`mailto:${brand.contact_email}`} className="underline underline-offset-4 text-foreground">
                    Register your acquisition criteria
                  </a>{" "}
                  to hear about the next one.
                </>
              )}
            </p>
          ) : (
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {listings.map((l) => (
                <ListingCard key={l.id ?? l.slug} listing={l} />
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>
            © {new Date().getFullYear()} {brand.firm_name}
            {brand.address ? ` · ${brand.address}` : ""}
          </span>
          <Link to="/" className="sr-only">
            Home
          </Link>
        </div>
        {brand.disclaimer && (
          <div className="mx-auto max-w-6xl px-4 pb-8">
            <p className="text-[11px] leading-5 text-muted-foreground">{brand.disclaimer}</p>
          </div>
        )}
      </footer>
    </div>
  );
}
