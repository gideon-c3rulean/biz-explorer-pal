import { Link } from "@tanstack/react-router";
import { Building2, ArrowUpRight, Lock } from "lucide-react";
import { formatListingPrice, getCountry } from "@/lib/geo";
import { EXAMPLE_LISTING_LABEL } from "@/lib/public-listings";

export type ListingCardData = {
  is_demo?: boolean;
  id?: string;
  slug: string | null;
  title: string;
  summary?: string | null;
  image_url?: string | null;
  price_label?: string | null;
  price_cents?: number | null;
  revenue_cents?: number | null;
  ebitda_cents?: number | null;
  industry?: string | null;
  location_city?: string | null;
  location_state?: string | null;
  country?: string | null;
  is_franchise?: boolean;
  is_confidential?: boolean;
  boosted?: boolean;
};

export function listingPriceText(l: ListingCardData) {
  return l.price_label || (l.price_cents ? formatListingPrice(l.price_cents, l.country) : "P.O.A");
}

/** Compact money for the metric strip: 1.2M / 480K, in the deal's own currency. */
export function compactMoney(cents: number | null | undefined, country: string | null | undefined) {
  if (!cents) return "—";
  const c = getCountry(country);
  const symbol =
    new Intl.NumberFormat(c.currencyLocale, { style: "currency", currency: c.currency })
      .formatToParts(1)
      .find((p) => p.type === "currency")?.value ?? "";
  const major = cents / (c.currencyDivisor ?? 100);
  const abs = Math.abs(major);
  const tiers: Array<[number, string]> = [
    [1_000_000_000_000, "T"],
    [1_000_000_000, "B"],
    [1_000_000, "M"],
    [1_000, "K"],
  ];
  const tier = tiers.find(([n]) => abs >= n);
  const value = tier ? major / tier[0] : major;
  const unit = tier?.[1] ?? "";
  return `${symbol}${value.toFixed(Math.abs(value) < 10 && unit ? 1 : 0)}${unit}`;
}

/** Deal reference — stable, derived from the id, so each card reads like a file. */
function dealRef(l: ListingCardData) {
  const seed = (l.id ?? l.slug ?? l.title).replace(/[^a-z0-9]/gi, "").toUpperCase();
  return `UB-${seed.slice(0, 4).padEnd(4, "X")}`;
}

export function ListingCard({ listing: l, preview = false }: { listing: ListingCardData; preview?: boolean }) {
  const place = [l.location_city, l.location_state].filter(Boolean).join(", ");
  const multiple =
    l.price_cents && l.ebitda_cents ? `${(l.price_cents / l.ebitda_cents).toFixed(1)}×` : "—";

  const inner = (
    <>
      {preview && <p className="border-b border-border bg-brand/10 px-3 py-1 text-xs font-medium text-brand">Preview only — not published</p>}
      {l.is_demo && <p className="border-b border-border bg-muted px-3 py-1 text-xs font-medium text-foreground">{EXAMPLE_LISTING_LABEL}</p>}
      {/* Visual plate */}
      <div className="relative aspect-[4/3] overflow-hidden bg-secondary">
        {l.image_url ? (
          <img
            src={l.image_url}
            alt={`${l.title}${place ? ` — ${place}` : ""}`}
            loading="lazy"
            className="absolute inset-0 size-full object-cover grayscale-[35%] saturate-[0.9] transition-all duration-[900ms] ease-out group-hover:grayscale-0 group-hover:saturate-100 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center">
            <Building2 className="size-8 text-muted-foreground/50" />
          </div>
        )}

        {/* Scrim — keeps the overlaid type readable on any photo */}
        <div className="absolute inset-0 bg-gradient-to-t from-foreground/85 via-foreground/25 to-foreground/10" />

        {/* Top rail: deal ref + status flags */}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-4">
          <span className="font-mono text-[10px] tracking-[0.18em] text-background/80">{dealRef(l)}</span>
          <span className="flex flex-col items-end gap-1.5">
            {l.boosted && !l.is_demo && (
              <span className="bg-background px-2 py-1 text-[9px] font-medium uppercase tracking-[0.16em] text-foreground">Priority</span>
            )}
            {l.is_franchise && (
              <span className="border border-background/50 px-2 py-1 text-[9px] font-medium uppercase tracking-[0.16em] text-background">Franchise</span>
            )}
            {l.is_confidential && (
              <span className="flex items-center gap-1 border border-background/50 px-2 py-1 text-[9px] font-medium uppercase tracking-[0.16em] text-background">
                <Lock className="size-2.5" /> Confidential
              </span>
            )}
          </span>
        </div>

        {/* Headline sits on the plate — the deal, not the photo, is the subject */}
        <div className="absolute inset-x-0 bottom-0 p-4">
          <p className="text-[10px] uppercase tracking-[0.16em] text-background/70">
            {[l.industry, place].filter(Boolean).join(" · ") || "Business for sale"}
          </p>
          <h3 className="mt-2 text-[17px] font-medium leading-snug tracking-tight text-background line-clamp-2">
            {l.title}
          </h3>
        </div>
      </div>

      {/* Metric ledger */}
      <div className="grid grid-cols-3 divide-x divide-border border-t border-border">
        {[
          { k: "Revenue", v: compactMoney(l.revenue_cents, l.country) },
          { k: "EBITDA", v: compactMoney(l.ebitda_cents, l.country) },
          { k: "Multiple", v: multiple },
        ].map((m) => (
          <div key={m.k} className="px-3 py-3">
            <p className="text-[9px] uppercase tracking-[0.16em] text-muted-foreground">{m.k}</p>
            <p className="mt-1 text-[15px] font-medium tabular-nums">{m.v}</p>
          </div>
        ))}
      </div>

      {/* Footer rail */}
      <div className="flex items-center justify-between border-t border-border px-4 py-3.5">
        <span className="text-[15px] font-medium tracking-tight">{listingPriceText(l)}</span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground transition-colors group-hover:text-foreground">
          Open dossier
          <ArrowUpRight className="size-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      </div>
    </>
  );

  const cls =
    "group flex flex-col overflow-hidden border border-border bg-card transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:border-foreground/40 hover:shadow-[0_18px_40px_-28px_rgba(0,0,0,0.55)]";

  if (preview) return <div className={cls}>{inner}</div>;
  return l.slug ? (
    <Link to="/listings/$slug" params={{ slug: l.slug }} className={cls}>{inner}</Link>
  ) : (
    <Link to="/listings" className={cls}>{inner}</Link>
  );
}

export function ListingCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden border border-border bg-card animate-pulse">
      <div className="aspect-[4/3] bg-muted" />
      <div className="grid grid-cols-3 divide-x divide-border border-t border-border">
        {[0, 1, 2].map((i) => (
          <div key={i} className="px-3 py-4 space-y-2">
            <div className="h-2 w-10 bg-muted rounded" />
            <div className="h-4 w-12 bg-muted rounded" />
          </div>
        ))}
      </div>
      <div className="border-t border-border px-4 py-4">
        <div className="h-4 w-24 bg-muted rounded" />
      </div>
    </div>
  );
}
