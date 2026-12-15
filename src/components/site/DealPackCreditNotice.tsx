import { useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import {
  DEAL_PACK_COPY,
  UPSELL_VIEWED_EVENT,
  type DealPackNoticeKind,
} from "@/lib/deal-pack-entitlement";

export function DealPackCreditNotice({
  kind,
  placement,
}: {
  kind: DealPackNoticeKind;
  placement: "deal_desk" | "dashboard";
}) {
  const tracked = useRef(false);
  const showUpsell = kind === "upsell";
  useEffect(() => {
    if (!showUpsell || tracked.current) return;
    tracked.current = true;
    window.__lovableEvents?.track?.(UPSELL_VIEWED_EVENT, { placement, destination: "/pricing" });
  }, [showUpsell, placement]);

  if (kind === "hidden" || kind === "unknown") return null;

  return (
    <section
      aria-label="Deal Pack"
      className="mt-4 rounded-lg border border-border bg-card p-4 sm:p-5"
    >
      <h2 className="text-base font-medium">
        {kind === "used" || kind === "upsell" ? DEAL_PACK_COPY.used : DEAL_PACK_COPY.headline}
      </h2>
      {kind === "free" && (
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{DEAL_PACK_COPY.detail}</p>
      )}
      {kind === "email" && (
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {DEAL_PACK_COPY.detail} {DEAL_PACK_COPY.email}
        </p>
      )}
      {kind === "upsell" && (
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{DEAL_PACK_COPY.upsell}</p>
      )}
      {kind === "used" && (
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Further Deal Packs on an active Solo, Growth or Scale plan are bought at the current
          catalogue price.
        </p>
      )}
      {((kind === "free" && placement === "dashboard") || kind === "email") && (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          {placement === "dashboard" && (
            <Link
              to="/deal-desk"
              className="inline-flex h-11 items-center text-sm font-medium text-brand hover:underline"
            >
              Open Deal Desk
            </Link>
          )}
          {kind === "email" && (
            <Link
              to="/account"
              className="inline-flex h-11 items-center text-sm font-medium text-brand hover:underline"
            >
              Confirm your email
            </Link>
          )}
        </div>
      )}
      {kind === "upsell" && (
        <div className="mt-4">
          <Link
            to="/pricing"
            hash="broker-plans"
            className="inline-flex h-11 w-full items-center justify-center bg-foreground px-4 text-sm font-medium text-background sm:w-auto"
          >
            {DEAL_PACK_COPY.plansCta}
          </Link>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            The pricing page lists Solo, Growth and Scale. Choosing a plan opens secure checkout.
            Signed out, registration comes first and returns you to pricing. Registration does not
            charge you.
          </p>
        </div>
      )}
    </section>
  );
}
