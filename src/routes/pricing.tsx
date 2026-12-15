import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { ArrowRight, CalendarClock, Lock, MessageSquare, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { MarketSwitcher, useMarket } from "@/components/site/MarketSwitcher";
import { ENABLED_COUNTRIES } from "@/lib/geo";
import { JsonLd } from "@/components/site/JsonLd";
import { ExpleeOfferCard } from "@/components/site/ExpleeOfferCard";
import { useAudRates } from "@/components/site/AudRates";
import { localPriceEstimate } from "@/lib/display-fx";
import {
  BROKER_ADDON_OFFERS,
  BROKER_SUBSCRIPTION_OFFERS,
  DEAL_PACK_OFFER,
  PRIVATE_SELLER_OFFER,
  formatPayable,
  getProductOffer,
  offerPriceInCountry,
} from "@/lib/commerce-catalogue";
import {
  startCatalogueCheckout,
  openBillingPortal,
  changeBrokerSubscription,
} from "@/lib/explee-commerce.functions";
import { supabase } from "@/integrations/supabase/client";
import { commerceCapacitySchema, type CommerceCapacity } from "@/lib/commerce-capacity";
import { useAuth } from "@/hooks/use-auth";
import {
  PRICING_INTENT_KEY,
  brokerPlanAction,
  brokerPlanComparison,
  perLiveListingExGstCents,
  planCta,
  pricingFaqs,
  pricingOfferCatalog,
  recommendedBrokerOffer,
  SHOW_PRICING_CUSTOMER_STORIES,
  validPricingIntent,
} from "@/lib/pricing-presentation";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Solo, Growth & Scale broker plans — Utopia.Broker pricing" },
      {
        name: "description",
        content:
          "Free broker accounts. Solo A$99, Growth A$199 and Scale A$399 monthly plus GST. Private business listings A$249 including GST for 180 days.",
      },
      { property: "og:title", content: "Broker subscriptions & private listings — Utopia.Broker" },
      {
        property: "og:description",
        content:
          "Transparent AUD pricing, active listing slots and self-service business advertising. Free registration without payment details.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://utopia.broker/pricing" }],
  }),
  component: PricingPage,
});

function track(name: string, properties: Record<string, string>) {
  window.__lovableEvents?.track?.(name, properties);
}

function rememberIntent(code: string | null) {
  try {
    if (code) localStorage.setItem(PRICING_INTENT_KEY, code);
    else localStorage.removeItem(PRICING_INTENT_KEY);
  } catch {
    /* storage restrictions leave the visitor on the page */
  }
}

function comparisonEstimate(
  label: string,
  offer: (typeof BROKER_SUBSCRIPTION_OFFERS)[number] | undefined,
  countryCode: string,
  rates: ReturnType<typeof useAudRates>,
) {
  if (!offer || countryCode === "AU") return null;
  const price = offerPriceInCountry(offer, countryCode);
  const cents = label.startsWith("Ex GST per live")
    ? perLiveListingExGstCents(offer)
    : label.startsWith("Monthly price")
      ? label.includes("including")
        ? price.includingTax
        : price.exTax
      : null;
  if (cents == null) return null;
  return localPriceEstimate(cents, countryCode, rates)?.local ?? null;
}

function PricingPage() {
  const { user } = useAuth();
  const { code: selectedMarket } = useMarket();
  const code = ENABLED_COUNTRIES.some((country) => country.code === selectedMarket)
    ? selectedMarket
    : "AU";
  const rates = useAudRates();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [capacity, setCapacity] = useState<CommerceCapacity | null>(null);
  const [intent, setIntent] = useState<string | null>(null);
  const change = useServerFn(changeBrokerSubscription);
  const checkout = useServerFn(startCatalogueCheckout);
  const portal = useServerFn(openBillingPortal);
  const growth = recommendedBrokerOffer();
  const growthPrice = offerPriceInCountry(growth, code);
  const comparison = brokerPlanComparison(code);
  const faqs = pricingFaqs(code);
  const intentOffer = intent
    ? (BROKER_SUBSCRIPTION_OFFERS.find((offer) => offer.code === intent) ??
      (intent === PRIVATE_SELLER_OFFER.code ? PRIVATE_SELLER_OFFER : null))
    : null;

  useEffect(() => {
    track("project.pricing_viewed", { source: "pricing" });
    try {
      setIntent(validPricingIntent(localStorage.getItem(PRICING_INTENT_KEY)));
    } catch {
      /* ignore */
    }
  }, []);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    void supabase.rpc("get_commerce_capacity").then(({ data }) => {
      const parsed = commerceCapacitySchema.safeParse(data);
      if (parsed.success) setCapacity(parsed.data);
    });
  }, [userId]);

  function signupHref(account: "broker" | "private_seller") {
    const params = new URLSearchParams({
      mode: "signup",
      account,
      country: code,
      redirect: "/pricing",
    });
    return `/auth?${params.toString()}`;
  }

  async function select(planCode: string) {
    const offer = getProductOffer(planCode);
    if (!offer || offer.perListing) return;
    const action = brokerPlanAction(offer, capacity);
    if (action === "current") return;
    const account = offer.customer === "private_seller" ? "private_seller" : "broker";
    if (!user) {
      rememberIntent(planCode);
      setIntent(planCode);
      track("project.broker_cta_clicked", {
        placement: "pricing_plan",
        destination: "signup",
        product: planCode,
        country: code,
      });
      window.location.href = signupHref(account);
      return;
    }
    setBusy(planCode);
    setError(null);
    try {
      if (action === "change") {
        track("project.broker_cta_clicked", {
          placement: "pricing_plan",
          destination: "plan_change",
          product: planCode,
          country: code,
        });
        const result = await change({ data: { planCode } });
        setError(result.message);
        setBusy(null);
        return;
      }
      track("project.broker_cta_clicked", {
        placement: "pricing_plan",
        destination: "checkout",
        product: planCode,
        country: code,
      });
      track("project.checkout_started", { product: planCode, source: "pricing", country: code });
      const result = await checkout({ data: { planCode, countryCode: code } });
      rememberIntent(null);
      window.location.href = result.url;
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Secure checkout could not start. No payment has been taken.",
      );
      setBusy(null);
    }
  }

  async function manage() {
    setBusy("portal");
    setError(null);
    track("project.broker_cta_clicked", {
      placement: "pricing_portal",
      destination: "billing_portal",
      country: code,
    });
    try {
      const result = await portal();
      window.location.href = result.url;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Billing could not be opened.");
      setBusy(null);
    }
  }

  function dismissIntent() {
    rememberIntent(null);
    setIntent(null);
  }

  const growthAction = brokerPlanAction(growth, capacity);
  const growthDisabled = growthAction === "current";

  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={pricingOfferCatalog()} />
      <SiteHeader />
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
          <p className="text-sm font-medium text-brand">Pricing</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-medium tracking-tight md:text-5xl">
            Choose how many businesses stay live.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground md:text-lg">
            Business brokers subscribe monthly for active listing slots and colleague logins. Owners
            selling one business pay once, for 180 days. Amounts are in AUD. Australian customers
            pay 10% GST on top. Other countries pay the ex-GST amount. Annual billing is not
            offered.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Button
              type="button"
              size="lg"
              className="bg-brand text-brand-foreground hover:bg-brand/90"
              disabled={busy === growth.code || growthDisabled}
              onClick={() => select(growth.code)}
            >
              {planCta(growth, growthAction)}
              <ArrowRight className="size-4" />
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link
                to="/auth"
                search={{
                  mode: "signup",
                  account: "broker",
                  country: code,
                  redirect: "/onboarding",
                }}
                onClick={() =>
                  track("project.broker_cta_clicked", {
                    placement: "pricing_hero_free",
                    destination: "signup",
                    country: code,
                  })
                }
              >
                Create a free broker account
              </Link>
            </Button>
          </div>
          <p className="mt-3 max-w-xl text-sm text-muted-foreground">
            {code === "AU" ? (
              <>
                {growth.name} is {formatPayable(growthPrice.exTax)}/month ex GST ·{" "}
                {formatPayable(growthPrice.includingTax)} including GST.
              </>
            ) : (
              <>
                {growth.name} is{" "}
                {localPriceEstimate(growthPrice.includingTax, code, rates)
                  ? `≈ ${localPriceEstimate(growthPrice.includingTax, code, rates)?.local}/month. `
                  : ""}
                Exact charge {formatPayable(growthPrice.includingTax)} AUD, no GST. Stripe confirms
                the final amount in your currency at checkout.
              </>
            )}{" "}
            Registration does not charge you. Secure checkout is the next step.
          </p>
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <Lock className="size-4" /> No card for the free account
            </span>
            <span className="inline-flex items-center gap-2">
              <CalendarClock className="size-4" /> Cancel at the end of the paid month
            </span>
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="size-4" /> Card details handled by Stripe
            </span>
          </div>
          <div className="mt-6">
            <p className="mb-2 text-sm text-muted-foreground">Currency</p>
            <MarketSwitcher />
          </div>
          {code !== "AU" && (
            <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
              You are charged the AUD amount shown, with no GST. There is no local-currency price.
            </p>
          )}
          <p className="mt-5 text-sm">
            <a href="#private-sellers" className="text-foreground underline underline-offset-4">
              I am selling my own business
            </a>
          </p>
        </div>
      </section>

      <section
        id="free-account"
        className="scroll-mt-20 border-b border-border bg-primary text-primary-foreground"
      >
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 md:grid-cols-2 md:items-center">
          <div>
            <p className="text-sm text-primary-foreground/70">Free tier</p>
            <h2 className="mt-2 text-3xl font-medium">
              Set up the brokerage before you pay to publish.
            </h2>
            <p className="mt-3 leading-7 text-primary-foreground/75">
              There is no separate trial of paid listing capacity. The free account is the way in:
              profile, dashboard and drafts, with no payment details. Publishing still needs a paid
              plan or the private listing fee.
            </p>
            <Button
              asChild
              size="lg"
              className="mt-6 bg-brand text-brand-foreground hover:bg-brand/90"
            >
              <Link
                to="/auth"
                search={{
                  mode: "signup",
                  account: "broker",
                  country: code,
                  redirect: "/onboarding",
                }}
                onClick={() =>
                  track("project.broker_cta_clicked", {
                    placement: "pricing_free",
                    destination: "signup",
                    country: code,
                  })
                }
              >
                Create a free broker account
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
          <ul className="space-y-3 text-sm leading-6">
            {[
              "Public broker profile and firm branding",
              "Dashboard, drafts and spreadsheet import",
              "Buyer-enquiry tools once a listing is live",
              "No subscription and no card on file",
            ].map((item) => (
              <li key={item} className="flex gap-2">
                <span aria-hidden>·</span>
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-5 py-12">
        {error && (
          <p
            role="alert"
            className="mb-8 border border-destructive/30 p-4 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        {intentOffer && (
          <div
            role="status"
            className="mb-8 flex flex-col gap-4 rounded-lg border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-sm leading-6">
              {user
                ? `${intentOffer.name} is saved on this browser. Secure checkout is the next step.`
                : `${intentOffer.name} is saved on this browser. Create your account, then return here to pay. Registration does not charge you.`}
            </p>
            <div className="flex flex-wrap gap-2">
              {user && brokerPlanAction(intentOffer, capacity) !== "current" && (
                <Button
                  type="button"
                  className="bg-brand text-brand-foreground hover:bg-brand/90"
                  disabled={busy === intentOffer.code}
                  onClick={() => select(intentOffer.code)}
                >
                  Continue to secure checkout
                </Button>
              )}
              {!user && (
                <Button asChild className="bg-brand text-brand-foreground hover:bg-brand/90">
                  <a
                    href={signupHref(
                      intentOffer.customer === "private_seller" ? "private_seller" : "broker",
                    )}
                    onClick={() =>
                      track("project.broker_cta_clicked", {
                        placement: "pricing_resume",
                        destination: "signup",
                        product: intentOffer.code,
                        country: code,
                      })
                    }
                  >
                    Create your account to continue
                  </a>
                </Button>
              )}
              <Button type="button" variant="outline" onClick={dismissIntent}>
                Choose a different plan
              </Button>
            </div>
          </div>
        )}

        <section id="broker-plans" className="scroll-mt-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-medium">Broker subscriptions</h2>
              <p className="mt-3 leading-7 text-muted-foreground">
                {growth.name} is the plan we recommend for a small brokerage:{" "}
                {growth.standardAllowance} live listings and {growth.seats} people. Solo costs more
                per live listing. Scale is the lower ex-GST cost per listing, for a larger firm.
                Billed monthly. Cancel any time; access lasts until the paid month ends.
              </p>
            </div>
            {user && (
              <Button type="button" variant="outline" disabled={busy === "portal"} onClick={manage}>
                Manage existing subscription
              </Button>
            )}
          </div>
          <div className="mt-8 grid items-stretch gap-5 md:grid-cols-3">
            {BROKER_SUBSCRIPTION_OFFERS.map((offer) => {
              const action = brokerPlanAction(offer, capacity);
              return (
                <ExpleeOfferCard
                  key={offer.code}
                  className={offer.popular ? "order-first md:order-none" : undefined}
                  offer={offer}
                  countryCode={code}
                  busy={busy === offer.code}
                  disabled={action === "current"}
                  onSelect={() => select(offer.code)}
                  cta={planCta(offer, action)}
                />
              );
            })}
          </div>
          <p className="mt-6 text-sm leading-6 text-muted-foreground">
            Signed out? Choosing a plan opens free registration, then brings you back here for
            secure checkout. You are not charged during registration. Need more than{" "}
            {comparison.offers[comparison.offers.length - 1]?.standardAllowance} live listings or{" "}
            {comparison.offers[comparison.offers.length - 1]?.seats} people?{" "}
            <Link
              to="/contact"
              onClick={() =>
                track("project.broker_cta_clicked", {
                  placement: "pricing_overflow",
                  destination: "contact",
                  country: code,
                })
              }
              className="text-foreground underline underline-offset-4"
            >
              Contact us
            </Link>
            . We will not quote a custom package on this page.
          </p>
        </section>

        <section id="compare" className="scroll-mt-20 border-t border-border py-12">
          <h2 className="text-3xl font-medium">Compare broker plans</h2>
          <p className="mt-3 max-w-2xl leading-7 text-muted-foreground">
            The differences are capacity and price. Profile, listing tools and the enquiry inbox are
            on every paid plan. Views, enquiries and vendor reports are available from the broker
            dashboard once a listing is published.
          </p>
          <div className="mt-6 grid gap-4 md:hidden">
            {[...comparison.offers]
              .sort((a, b) => Number(Boolean(b.popular)) - Number(Boolean(a.popular)))
              .map((offer) => {
                const index = comparison.offers.indexOf(offer);
                return (
                  <div
                    key={offer.code}
                    className={
                      offer.popular
                        ? "rounded-lg border border-brand bg-brand/5 p-4"
                        : "rounded-lg border border-border p-4"
                    }
                  >
                    <h3 className="font-medium">
                      {offer.name}
                      {offer.popular && (
                        <span className="ml-2 text-xs font-normal text-brand">Recommended</span>
                      )}
                    </h3>
                    <dl className="mt-3">
                      {comparison.rows.map((row) => (
                        <div
                          key={row.label}
                          className="flex items-start justify-between gap-4 border-t border-border py-2 text-sm"
                        >
                          <dt className="text-muted-foreground">{row.label}</dt>
                          <dd className="text-right">{row.cells[index]}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                );
              })}
          </div>
          <div className="mt-6 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th scope="col" className="sticky left-0 bg-background py-3 pr-4 font-medium">
                    <span className="sr-only">Feature</span>
                  </th>
                  {comparison.offers.map((offer) => (
                    <th
                      key={offer.code}
                      scope="col"
                      className={`px-3 py-3 font-medium ${offer.popular ? "bg-brand/10" : ""}`}
                    >
                      {offer.name}
                      {offer.popular && (
                        <span className="mt-1 block text-xs font-normal text-brand">
                          Recommended
                        </span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {comparison.rows.map((row) => (
                  <tr key={row.label} className="border-b border-border">
                    <th
                      scope="row"
                      className="sticky left-0 bg-background py-3 pr-4 text-left font-normal text-muted-foreground"
                    >
                      {row.label}
                    </th>
                    {row.cells.map((cell, index) => (
                      <td
                        key={`${row.label}-${comparison.offers[index]?.code}`}
                        className={`px-3 py-3 ${comparison.offers[index]?.popular ? "bg-brand/10" : ""}`}
                      >
                        {cell}
                        {(() => {
                          const estimate = comparisonEstimate(row.label, comparison.offers[index], code, rates);
                          return estimate ? <span className="mt-1 block text-xs text-muted-foreground">≈ {estimate}</span> : null;
                        })()}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="addons" className="scroll-mt-20 border-t border-border py-12">
          <h2 className="text-3xl font-medium">Deal Pack and add-ons</h2>
          <p className="mt-3 max-w-2xl leading-7 text-muted-foreground">
            These are for brokers with an active Solo, Growth or Scale plan. Australian prices include 10% GST. Other countries pay the ex-GST amount. No buyer or sale is guaranteed.
          </p>
          <div className="mt-8 grid items-stretch gap-5 md:grid-cols-3">
            <ExpleeOfferCard
              offer={DEAL_PACK_OFFER}
              countryCode={code}
              busy={false}
              onSelect={() => {
                track("project.broker_cta_clicked", { placement: "pricing_deal_pack", destination: "deal_desk", product: DEAL_PACK_OFFER.code, country: code });
                window.location.href = "/deal-desk";
              }}
              cta="Choose a listing in Deal Desk"
            />
            {BROKER_ADDON_OFFERS.map((offer) => (
              <ExpleeOfferCard
                key={offer.code}
                offer={offer}
                countryCode={code}
                busy={busy === offer.code}
                onSelect={() => select(offer.code)}
                cta={`Add ${offer.name}`}
              />
            ))}
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            The Deal Pack button opens Deal Desk, where you choose the listing and pay. It does not charge you from this card.
          </p>
          <div className="mt-8 border border-border p-5">
            <h3 className="text-xl font-medium">Network</h3>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
              Five or more offices of one network, each arranged as Scale, are {code === "AU" ? formatPayable(33900) : (localPriceEstimate(33900, code, rates) ? `≈ ${localPriceEstimate(33900, code, rates)?.local}` : formatPayable(33900))} per office per month {code === "AU" ? "ex GST" : "approximate"}
              {code === "AU" ? ` (${formatPayable(Math.round(33900 * 1.1))} including GST)` : ` (exact ${formatPayable(33900)} AUD, no GST)`}. This is not available in checkout and no payment is taken here.
            </p>
            <Button asChild variant="outline" className="mt-4">
              <Link to="/contact" onClick={() => track("project.broker_cta_clicked", { placement: "pricing_network", destination: "contact", country: code })}>Contact us about Network</Link>
            </Button>
          </div>
        </section>

        <section id="private-sellers" className="scroll-mt-20 border-t border-border py-12">
          <h2 className="text-3xl font-medium">Selling your own business</h2>
          <p className="mt-3 max-w-2xl leading-7 text-muted-foreground">
            This is self-service advertising, not a brokerage engagement. One listing, 180 days, no
            sale commission and no renewal unless you buy again.
          </p>
          <div className="mt-8 grid items-start gap-8 md:grid-cols-2">
            <ExpleeOfferCard
              offer={PRIVATE_SELLER_OFFER}
              countryCode={code}
              busy={busy === PRIVATE_SELLER_OFFER.code}
              onSelect={() => select(PRIVATE_SELLER_OFFER.code)}
              cta={planCta(PRIVATE_SELLER_OFFER, "new")}
            />
            <div>
              <h3 className="text-xl font-semibold">
                Prepare the advertisement, then pay to publish.
              </h3>
              <p className="mt-4 leading-7 text-muted-foreground">
                You review and approve the listing before checkout. After verified payment you
                manage enquiries from your account. You remain responsible for accuracy, your
                authority to advertise, and replies to buyers. No buyer or sale is guaranteed.
              </p>
              <Button asChild variant="outline" className="mt-5">
                <Link
                  to="/explee"
                  onClick={() =>
                    track("project.broker_cta_clicked", {
                      placement: "pricing_prepare_listing",
                      destination: "explee",
                      country: code,
                    })
                  }
                >
                  Prepare my listing first
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="grid gap-5 border-t border-border py-12 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Lock,
              title: "Free account, no card",
              text: "Registration never asks for payment details and never grants paid listing capacity.",
            },
            {
              icon: CalendarClock,
              title: "Cancel at period end",
              text: "Monthly plans keep working until the paid month ends. Billing is set to cancel then, not immediately.",
            },
            {
              icon: ShieldCheck,
              title: "Stripe handles the card",
              text: "Payment data is processed by Stripe and is not stored on Utopia.Broker servers.",
            },
            {
              icon: MessageSquare,
              title: "A person answers",
              text: "Contact us on business days. Broker messages that mention Broker are answered within one business day.",
            },
          ].map((item) => (
            <div key={item.title} className="rounded-lg border border-border p-5">
              <item.icon className="size-5 text-brand" />
              <h3 className="mt-3 font-medium">{item.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.text}</p>
            </div>
          ))}
        </section>

        {SHOW_PRICING_CUSTOMER_STORIES ? (
          <aside className="rounded-lg border border-dashed border-border p-5">
            <h2 className="text-lg font-medium">Customer stories</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              TODO: Add verified broker quotes, firm names or outcome figures here. Do not publish
              testimonials, customer counts or logos until they are approved. Nothing in this slot
              is a customer claim.
            </p>
          </aside>
        ) : null}

        <section id="pricing-faq" className="scroll-mt-20 max-w-3xl py-12">
          <h2 className="text-3xl font-medium">Questions before you pay</h2>
          <Accordion type="single" collapsible className="mt-6">
            {faqs.map((item) => (
              <AccordionItem key={item.id} value={item.id}>
                <AccordionTrigger className="text-base">{item.question}</AccordionTrigger>
                <AccordionContent className="leading-7 text-muted-foreground">
                  {item.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
          <p className="mt-4 text-sm text-muted-foreground">
            <Link to="/terms" className="underline underline-offset-4">
              Terms of use
            </Link>
            {" · "}
            <Link to="/privacy" className="underline underline-offset-4">
              Privacy
            </Link>
            {" · "}
            <Link to="/contact" className="underline underline-offset-4">
              Contact
            </Link>
          </p>
        </section>
      </main>

      <section className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-12 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-2xl font-medium">Start with a free account, or go to Growth.</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Same prices as the plans above. No annual discount is applied.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              type="button"
              className="bg-brand text-brand-foreground hover:bg-brand/90"
              disabled={busy === growth.code || growthDisabled}
              onClick={() => select(growth.code)}
            >
              {planCta(growth, growthAction)}
            </Button>
            <Button asChild variant="outline">
              <Link
                to="/auth"
                search={{
                  mode: "signup",
                  account: "broker",
                  country: code,
                  redirect: "/onboarding",
                }}
                onClick={() =>
                  track("project.broker_cta_clicked", {
                    placement: "pricing_final",
                    destination: "signup",
                    country: code,
                  })
                }
              >
                Create a free broker account
              </Link>
            </Button>
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
