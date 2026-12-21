import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { SITE_URL } from "@/lib/seo";
import {
  formatValuationMoney,
  valuationListingOffer,
  valuationSharePath,
  type PublicValuation,
} from "@/lib/valuation-lead";
import { UTOPIA_VALUE_UPSELL } from "@/lib/utopia-value-upsell";

export function ValuationOutcome({
  result,
  country,
  role,
}: {
  result: PublicValuation;
  country: string;
  role?: "broker" | "owner";
}) {
  const offer = valuationListingOffer(country);
  const [origin, setOrigin] = useState(SITE_URL);
  const [copied, setCopied] = useState(false);
  const sharePath = valuationSharePath(result.id);
  const url = `${origin}${sharePath}`;
  const low = formatValuationMoney(result.valueLow, result.currency);
  const high = formatValuationMoney(result.valueHigh, result.currency);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function share() {
    const payload = {
      title: "Indicative business value range",
      text: `Indicative value range ${low}–${high}. Not a formal valuation or financial advice.`,
      url,
    };
    if (typeof navigator.share === "function") {
      try {
        await navigator.share(payload);
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await copyLink();
  }

  const brokerFirst = role !== "owner";

  return (
    <div>
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        Indicative value range
      </h2>
      <p className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
        {low}
        <span className="text-muted-foreground"> – </span>
        {high}
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        {result.multipleLow.toFixed(1)}×–{result.multipleHigh.toFixed(1)}×{" "}
        {result.earningsBasis === "sde" ? "seller's discretionary earnings" : "EBITDA"} ·{" "}
        {result.currency}
      </p>
      <div className="mt-6" role="img" aria-label={`Indicative range from ${low} to ${high}`}>
        <div className="relative h-3 rounded-full bg-muted">
          <div
            className="absolute inset-y-0 rounded-full bg-brand"
            style={{ left: "8%", right: "8%" }}
          />
        </div>
        <div className="mt-2 flex justify-between gap-3 text-sm">
          <span>{result.multipleLow.toFixed(1)}×</span>
          <span>{result.multipleHigh.toFixed(1)}×</span>
        </div>
      </div>
      <p className="mt-6 text-sm leading-6 text-muted-foreground">{result.reasoning}</p>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">{result.notice}</p>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={() => void copyLink()}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-input bg-white px-4 text-sm font-semibold"
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? "Link copied" : "Copy link"}
        </button>
        <button
          type="button"
          onClick={() => void share()}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-input bg-white px-4 text-sm font-semibold"
        >
          <Share2 className="size-4" />
          Share
        </button>
      </div>
      <label className="mt-3 block text-xs text-muted-foreground" htmlFor="valuation-share-url">
        Share link
        <input
          id="valuation-share-url"
          readOnly
          value={url}
          className="mt-1 w-full rounded-lg border border-input bg-white px-3 py-2 text-sm text-foreground"
        />
      </label>

      <UtopiaValueUpsell />

      <div className="mt-8 grid gap-3">
        {brokerFirst ? (
          <>
            <BrokerCta primary={role === "broker" || role === undefined} />
            <OwnerCta offer={offer} primary={false} />
          </>
        ) : (
          <>
            <OwnerCta offer={offer} primary />
            <BrokerCta primary={false} />
          </>
        )}
      </div>
    </div>
  );
}

function UtopiaValueUpsell() {
  return (
    <aside className="mt-8 rounded-2xl border border-brand/25 bg-brand/5 p-4 sm:p-5">
      <h3 className="text-sm font-semibold">{UTOPIA_VALUE_UPSELL.heading}</h3>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{UTOPIA_VALUE_UPSELL.body}</p>
      <a
        href={UTOPIA_VALUE_UPSELL.href}
        target="_blank"
        rel="noopener noreferrer"
        className={`${primaryClass} mt-4`}
      >
        {UTOPIA_VALUE_UPSELL.cta}
      </a>
    </aside>
  );
}

function BrokerCta({ primary }: { primary: boolean }) {
  return (
    <Link
      to="/auth"
      search={{ mode: "signup", account: "broker", redirect: "/onboarding" }}
      className={primary ? primaryClass : secondaryClass}
    >
      Create a free broker account
    </Link>
  );
}

function OwnerCta({
  offer,
  primary,
}: {
  offer: ReturnType<typeof valuationListingOffer>;
  primary: boolean;
}) {
  return (
    <div>
      <Link
        to="/pricing"
        hash="private-sellers"
        className={primary ? primaryClass : secondaryClass}
      >
        {offer.name} · {offer.amountLabel} {offer.taxNote}
      </Link>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        One advertisement for {offer.days} days. This opens the existing checkout. The estimate
        itself does not take payment.
        {offer.taxNote.startsWith("including")
          ? ""
          : " Australian checkout adds GST. The pricing page confirms the amount."}
      </p>
    </div>
  );
}

const primaryClass =
  "inline-flex min-h-11 w-full items-center justify-center rounded-full bg-brand px-4 py-2.5 text-center text-sm font-semibold text-brand-foreground hover:opacity-90";
const secondaryClass =
  "inline-flex min-h-11 w-full items-center justify-center rounded-full border border-foreground/15 bg-white px-4 py-2.5 text-center text-sm font-semibold hover:border-brand";
