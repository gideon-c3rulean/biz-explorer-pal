import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatPayable, offerPriceInCountry, type ProductOffer } from "@/lib/commerce-catalogue";
import { localPriceEstimate } from "@/lib/display-fx";
import { offerBenefits, perLiveListingExGstCents, planAudience } from "@/lib/pricing-presentation";
import { useAudRates } from "@/components/site/AudRates";

export function ExpleeOfferCard({
  offer,
  countryCode,
  busy,
  onSelect,
  cta,
  disabled = false,
  disabledReason,
  className,
}: {
  offer: ProductOffer;
  countryCode: string;
  busy: boolean;
  onSelect: () => void;
  cta: string;
  disabled?: boolean;
  disabledReason?: string;
  className?: string;
}) {
  const price = offerPriceInCountry(offer, countryCode);
  const rates = useAudRates();
  const charge = offer.kind === "sub" ? price.exTax : price.includingTax;
  const local = localPriceEstimate(charge, countryCode, rates);
  const localSlot = perLiveListingExGstCents(offer);
  const localSlotPrice = localSlot == null ? null : localPriceEstimate(localSlot, countryCode, rates);
  const audience = planAudience(offer.code);
  const perSlot = localSlot;
  const benefits = offerBenefits(offer);
  return (
    <article
      data-plan={offer.code}
      className={cn(
        "flex h-full flex-col overflow-hidden rounded-lg border bg-card",
        offer.popular ? "border-brand ring-1 ring-brand" : "border-border",
        className,
      )}
    >
      {offer.popular && (
        <p className="bg-brand px-5 py-2 text-center text-xs font-semibold text-brand-foreground">
          Recommended
        </p>
      )}
      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-brand">
          {audience?.label ??
            (offer.billingFrequency === "monthly" ? "Monthly subscription" : "One-off purchase")}
        </p>
        <h3 className="mt-2 text-xl font-semibold">{offer.name}</h3>
        {audience && (
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{audience.blurb}</p>
        )}
        <div className="mt-5">
          <p className="text-3xl font-semibold tracking-tight">
            {local ? `≈ ${local.local}` : formatPayable(charge)}
            {offer.renewsMonthly && (
              <span className="text-sm font-normal text-muted-foreground"> / month</span>
            )}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {countryCode === "AU"
              ? offer.kind === "sub"
                ? `+ GST · ${formatPayable(price.includingTax)} total / month`
                : "Including GST · AUD"
              : local
                ? `Exact ${formatPayable(price.includingTax)} AUD, no GST. Stripe confirms the final ${local.currency} amount at checkout.`
                : "AUD · no GST · this is the amount charged"}
          </p>
          {perSlot != null && (
            <p className="mt-2 text-sm">
              {localSlotPrice ? `≈ ${localSlotPrice.local} · ` : ""}
              {formatPayable(perSlot)} per live listing, ex GST
            </p>
          )}
        </div>
        <ul className="mt-5 space-y-2 border-t border-border pt-4 text-sm">
          {benefits.map((item) => (
            <li key={item} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-brand" />
              {item}
            </li>
          ))}
        </ul>
        <ul className="mt-4 space-y-2 text-xs leading-5 text-muted-foreground">
          {offer.excludes.map((item) => (
            <li key={item} className="flex gap-2">
              <X className="mt-0.5 size-3.5 shrink-0" />
              {item}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs leading-5 text-muted-foreground">{offer.cancellation}</p>
        {disabledReason && (
          <p className="mt-3 text-xs leading-5 text-muted-foreground">{disabledReason}</p>
        )}
        <Button
          type="button"
          className={cn(
            "mt-auto w-full",
            offer.popular && !disabled && "bg-brand text-brand-foreground hover:bg-brand/90",
          )}
          variant={offer.popular && !disabled ? "default" : "outline"}
          disabled={busy || disabled}
          onClick={onSelect}
        >
          {busy ? "Starting secure checkout…" : cta}
        </Button>
      </div>
    </article>
  );
}
