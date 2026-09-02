import { Link } from "@tanstack/react-router";
import { Building2, MapPin } from "lucide-react";
import { formatListingPrice } from "@/lib/geo";

export type ListingCardData = {
  id?: string;
  slug: string | null;
  title: string;
  summary?: string | null;
  image_url?: string | null;
  price_label?: string | null;
  price_cents?: number | null;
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

export function ListingCard({ listing: l }: { listing: ListingCardData }) {
  const inner = (
    <>
      {l.image_url ? (
        <div className="relative aspect-[16/10] overflow-hidden bg-muted">
          <img src={l.image_url} alt={`${l.title}${[l.location_city, l.location_state].filter(Boolean).length ? " — " + [l.location_city, l.location_state].filter(Boolean).join(", ") : ""}`} loading="lazy"
            className="absolute inset-0 size-full object-cover group-hover:scale-[1.02] transition duration-700 ease-out" />
          {l.boosted && (
            <span className="absolute top-2 left-2 text-[10px] uppercase tracking-wider bg-foreground text-background px-2 py-1 font-medium">Boosted</span>
          )}
          {l.is_franchise && (
            <span className="absolute top-2 right-2 text-[10px] uppercase tracking-wider bg-background/90 text-foreground px-2 py-1 font-medium">Franchise</span>
          )}
          {l.is_confidential && (
            <span className="absolute bottom-2 left-2 text-[10px] uppercase tracking-wider bg-foreground/90 text-background px-2 py-1 font-medium">🔒 Confidential</span>
          )}
        </div>
      ) : (
        <div className="aspect-[16/10] bg-secondary grid place-items-center text-muted-foreground text-xs">
          <div className="text-center">
            <div className="size-10 border border-border grid place-items-center mx-auto mb-2">
              <Building2 className="size-5 text-foreground/60" />
            </div>
            No image
          </div>
        </div>
      )}
      <div className="p-5 flex flex-col flex-1">
        <div className="micro-label flex items-center gap-1.5">
          <MapPin className="size-3" />
          {[l.location_city, l.location_state].filter(Boolean).join(" · ") || "Australia"}
        </div>
        <h3 className="mt-2.5 font-medium tracking-tight text-[15px] leading-snug line-clamp-2">{l.title}</h3>
        <p className="mt-2 text-sm text-muted-foreground line-clamp-2 flex-1">{l.summary}</p>
        <div className="mt-4 pt-4 border-t border-border flex items-center justify-between">
          <span className="font-medium text-foreground">{listingPriceText(l)}</span>
          <span className="text-xs text-muted-foreground opacity-0 group-hover:opacity-100 transition">View ›</span>
        </div>
      </div>
    </>
  );
  const cls = "group flex flex-col overflow-hidden border border-border bg-card card-lift";
  return l.slug ? (
    <Link to="/listings/$slug" params={{ slug: l.slug }} className={cls}>{inner}</Link>
  ) : (
    <Link to="/listings" className={cls}>{inner}</Link>
  );
}

export function ListingCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden border border-border bg-card animate-pulse">
      <div className="aspect-[16/10] bg-muted" />
      <div className="p-4 space-y-3">
        <div className="h-3 w-24 bg-muted rounded" />
        <div className="h-4 w-3/4 bg-muted rounded" />
        <div className="h-3 w-full bg-muted rounded" />
        <div className="h-4 w-20 bg-muted rounded" />
      </div>
    </div>
  );
}
