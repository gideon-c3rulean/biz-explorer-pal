import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatListingPrice, getCountry } from '@/lib/geo';
import { offerPriceInCountry, type ProductOffer } from '@/lib/commerce-catalogue';

export function ExpleeOfferCard({ offer, countryCode, busy, onSelect, cta }: {
  offer: ProductOffer;
  countryCode: string;
  busy: boolean;
  onSelect: () => void;
  cta: string;
}) {
  const country = getCountry(countryCode);
  const price = offerPriceInCountry(offer, countryCode);
  return (
    <article className="flex h-full flex-col rounded-lg border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{offer.name}</h3>
          <p className="mt-1 text-xs uppercase tracking-[0.14em] text-muted-foreground">
            {offer.billingFrequency === 'monthly' ? 'Monthly subscription' : 'One-off purchase'}
          </p>
        </div>
        {offer.boostedAllowance > 0 && <span className="rounded-full bg-brand/10 px-2 py-1 text-xs font-medium text-brand">Includes boost</span>}
      </div>
      <div className="mt-5">
        <p className="text-3xl font-semibold tracking-tight">
          {formatListingPrice(price.includingTax, countryCode)}
          {offer.renewsMonthly && <span className="text-sm font-normal text-muted-foreground"> / month</span>}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {formatListingPrice(price.exTax, countryCode)} ex {price.tax.label} · {country.currency}
        </p>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3 border-y border-border py-4 text-sm">
        <div><dt className="text-xs text-muted-foreground">Standard listings</dt><dd className="mt-1 font-medium">{offer.standardAllowance}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Boosted listings</dt><dd className="mt-1 font-medium">{offer.boostedAllowance}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Published duration</dt><dd className="mt-1 font-medium">{offer.publicationDays} days</dd></div>
        <div><dt className="text-xs text-muted-foreground">Credit expiry</dt><dd className="mt-1 font-medium">{offer.creditExpiryMonths} months</dd></div>
      </dl>
      <ul className="mt-4 space-y-2 text-sm">
        {offer.includes.map((item) => <li key={item} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-brand" />{item}</li>)}
      </ul>
      <ul className="mt-4 space-y-2 text-xs leading-5 text-muted-foreground">
        {offer.excludes.map((item) => <li key={item} className="flex gap-2"><X className="mt-0.5 size-3.5 shrink-0" />{item}</li>)}
      </ul>
      <div className="mt-5 space-y-2 text-xs leading-5 text-muted-foreground">
        <p>{offer.rollover}</p>
        <p>{offer.cancellation}</p>
      </div>
      <Button className="mt-6 w-full bg-brand text-brand-foreground hover:bg-brand/90" disabled={busy} onClick={onSelect}>
        {busy ? 'Starting secure checkout…' : cta}
      </Button>
    </article>
  );
}
