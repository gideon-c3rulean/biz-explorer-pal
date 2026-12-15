import {
  BROKER_SUBSCRIPTION_OFFERS,
  PRIVATE_SELLER_OFFER,
  formatPayable,
  getProductOffer,
  offerPriceInCountry,
  type ProductOffer,
} from "./commerce-catalogue";

/** Annual billing is not a catalogue or provider option. Do not present a discount for it. */
export const ANNUAL_BILLING_AVAILABLE = false;

/** Flip when verified broker quotes exist. The section stays out of the public page until then. */
export const SHOW_PRICING_CUSTOMER_STORIES = false;

export const PRICING_INTENT_KEY = "ub.pricing-plan";

const CONTACT_EMAIL = "hello@utopiacapfin.com";

export type PlanAudience = { label: string; blurb: string };

const AUDIENCES: Record<string, PlanAudience> = {
  broker_solo_monthly: {
    label: "Independent broker",
    blurb: "One person, with a small number of businesses live at once.",
  },
  broker_growth_monthly: {
    label: "Small brokerage",
    blurb: "A working portfolio and a few colleagues in the same firm.",
  },
  broker_scale_monthly: {
    label: "Multi-broker firm",
    blurb: "A larger book, with up to ten people on one subscription.",
  },
  private_listing_180d: {
    label: "Private seller",
    blurb: "Advertise one business yourself for a fixed period.",
  },
};

export function planAudience(code: string): PlanAudience | null {
  return AUDIENCES[code] ?? null;
}

export function recommendedBrokerOffer(): ProductOffer {
  const offer = BROKER_SUBSCRIPTION_OFFERS.find((item) => item.popular);
  if (!offer) throw new Error("Catalogue has no recommended broker plan.");
  return offer;
}

/** Ex-GST cents per active listing slot. Rounded to the cent. Not a separate charge. */
export function perLiveListingExGstCents(offer: ProductOffer): number | null {
  if (offer.kind !== "sub" || offer.standardAllowance <= 0) return null;
  return Math.round(offer.priceAudCentsExTax / offer.standardAllowance);
}

export function validPricingIntent(code: string | null): string | null {
  if (!code || !getProductOffer(code)) return null;
  return code;
}

export type PlanAction = "new" | "current" | "change";

export function brokerPlanAction(
  offer: ProductOffer,
  capacity: {
    subscriptionId: string | null;
    periodEnd: string | null;
    planCode: string | null;
  } | null,
): PlanAction {
  const live = Boolean(
    capacity?.subscriptionId && capacity.periodEnd && Date.parse(capacity.periodEnd) > Date.now(),
  );
  if (offer.kind !== "sub" || offer.addon || !live) return "new";
  return capacity?.planCode === offer.code ? "current" : "change";
}

export function planCta(offer: ProductOffer, action: PlanAction): string {
  if (action === "current") return "Current plan";
  if (action === "change") return `Change to ${offer.name}`;
  if (offer.code === "deal_pack") return "Choose a listing in Deal Desk";
  if (offer.addon) return `Add ${offer.name}`;
  if (offer.kind === "single") return "Advertise for 180 days";
  return `Start ${offer.name}`;
}

const LISTING_OR_PLAN_COPY =
  /0 days|0 businesses|saved-search|One login|Standard placement|Help preparing the advertisement|Keep \d+ businesses/;

/** Benefit lines for display. Add-ons never use the listing or plan templates. */
export function offerBenefits(offer: ProductOffer): string[] {
  if (offer.addon || offer.perListing) {
    if (offer.includes.length === 0) {
      throw new Error(`No inclusions are defined for ${offer.code}.`);
    }
    const borrowed = offer.includes.filter((line) => LISTING_OR_PLAN_COPY.test(line));
    if (borrowed.length > 0) {
      throw new Error(`Add-on ${offer.code} cannot use listing or plan feature copy.`);
    }
    return offer.includes;
  }
  if (offer.kind === "single") {
    return [
      `One business listing, live for ${offer.publicationDays} days`,
      "Help preparing the advertisement, which you approve before it is public",
      "Edit the listing from your dashboard",
      "Buyer enquiries in your account",
      "Views and enquiry activity for that listing",
      "Buyers with a matching saved search can be notified",
      "Standard placement on the marketplace",
      "No sale commission, and no automatic renewal",
    ];
  }
  const lines = [
    `Keep ${offer.standardAllowance} businesses published at once`,
    offer.seats === 1
      ? "One login, for an independent broker"
      : `${offer.seats} people can sign in under the same firm`,
    "A public broker profile buyers can open",
    "Create, edit, pause and mark listings sold",
    "Buyer enquiries in one inbox",
    "A dashboard for listing status, views and enquiries",
  ];
  if (offer.includes.some((item) => item.toLowerCase().includes("portfolio analytics"))) {
    lines.push("Portfolio analytics and reporting");
  }
  return lines;
}

export type ComparisonRow = { label: string; cells: string[] };

export function brokerPlanComparison(countryCode: string): {
  offers: ProductOffer[];
  rows: ComparisonRow[];
} {
  const offers = BROKER_SUBSCRIPTION_OFFERS;
  const prices = offers.map((offer) => offerPriceInCountry(offer, countryCode));
  const rows: ComparisonRow[] = [
    {
      label: "Who it is for",
      cells: offers.map((offer) => planAudience(offer.code)?.label ?? offer.name),
    },
    {
      label: countryCode === "AU" ? "Monthly price, ex GST" : "Monthly price, AUD",
      cells: prices.map((price) => formatPayable(price.exTax)),
    },
  ];
  if (countryCode === "AU") {
    rows.push({
      label: "Monthly price, including GST",
      cells: prices.map((price) => formatPayable(price.includingTax)),
    });
  }
  rows.push(
    {
      label: "Businesses live at once",
      cells: offers.map((offer) => String(offer.standardAllowance)),
    },
    {
      label: "Ex GST per live listing",
      cells: offers.map((offer) => {
        const cents = perLiveListingExGstCents(offer);
        return cents == null ? "—" : formatPayable(cents);
      }),
    },
    { label: "People who can sign in", cells: offers.map((offer) => String(offer.seats)) },
    { label: "Public broker profile", cells: offers.map(() => "Included") },
    { label: "Listing management and buyer enquiries", cells: offers.map(() => "Included") },
    { label: "Drafts, paused and sold listings", cells: offers.map(() => "Do not use a slot") },
    { label: "Billing period", cells: offers.map(() => "Monthly") },
    { label: "Annual discount", cells: offers.map(() => "Not offered") },
    { label: "Cancellation", cells: offers.map(() => "End of the paid month") },
  );
  return { offers, rows };
}

const solo = () =>
  BROKER_SUBSCRIPTION_OFFERS.find((offer) => offer.code === "broker_solo_monthly")!;
const growth = () => recommendedBrokerOffer();
const scale = () =>
  BROKER_SUBSCRIPTION_OFFERS.find((offer) => offer.code === "broker_scale_monthly")!;

export function pricingFaqs(
  countryCode: string,
): Array<{ id: string; question: string; answer: string }> {
  const growthPrice = offerPriceInCountry(growth(), countryCode);
  const privatePrice = offerPriceInCountry(PRIVATE_SELLER_OFFER, "AU");
  const shownGrowth =
    countryCode === "AU"
      ? `${formatPayable(growthPrice.exTax)} ex GST (${formatPayable(growthPrice.includingTax)} including GST)`
      : `${formatPayable(growthPrice.includingTax)} AUD, with no GST`;
  return [
    {
      id: "free",
      question: "Is the free broker account actually free?",
      answer:
        "Yes. Registration does not ask for payment details and does not publish listings or start a subscription. You can set up a broker profile, use the dashboard and prepare drafts, including spreadsheet imports. Your first Deal Pack — an indicative valuation summary, teaser and information memorandum for one listing — is included. It is not a formal valuation and does not guarantee a buyer. Publishing uses paid capacity, which is a separate checkout. Further Deal Packs require Solo, Growth or Scale.",
    },
    {
      id: "slot",
      question: "What is an active listing slot?",
      answer:
        "One published listing that is still active uses one slot. Drafts, paused listings and sold listings do not. Slots are capacity you hold while the subscription is paid. They are not credits that build up or roll into the next month.",
    },
    {
      id: "cancel",
      question: "Can I cancel, and when does access stop?",
      answer:
        "Broker plans renew monthly. You can cancel any time from billing. Cancellation takes effect at the end of the period you have already paid, and listing capacity continues until then. The billing portal cancels at period end rather than cutting access off immediately.",
    },
    {
      id: "refund",
      question: "What is the refund policy?",
      answer:
        "This page does not offer a blanket money-back guarantee. Refunds do not limit consumer rights that apply to you. The private listing is a one-time payment with no automatic renewal. Subscription changes are confirmed by the payment provider before paid capacity changes. The full wording is on the terms page.",
    },
    {
      id: "data",
      question: "What happens to my listings and data if I downgrade or leave?",
      answer:
        "Downgrades keep your data. If the new plan has fewer live listings or seats than you are using, pause listings or remove colleague access before you publish more. You can ask for an export or deletion of your account from the contact page. Card details are handled by Stripe and are not stored on Utopia.Broker.",
    },
    {
      id: "trial-annual",
      question: "Is there a free trial or an annual discount?",
      answer: `There is no trial of paid listing capacity, and annual billing is not offered, so there is no yearly discount. The free broker account is how you set up before you pay. Growth, the recommended plan, is ${shownGrowth} per month.`,
    },
    {
      id: "commission",
      question: "Do these prices include a commission if a business sells?",
      answer: `No. The amounts on this page are fixed catalogue prices, not a percentage of a sale. A private listing is ${formatPayable(privatePrice.includingTax)} including GST in Australia for ${PRIVATE_SELLER_OFFER.publicationDays} days, with no sale commission. Broker plans are monthly fees for slots and seats. No plan guarantees a buyer, a sale or revenue.`,
    },
    {
      id: "seats",
      question: "Can my colleagues use the same subscription?",
      answer: `${solo().name} includes ${solo().seats} login, ${growth().name} includes ${growth().seats}, and ${scale().name} includes ${scale().seats}. Those limits are enforced. Extra people need a plan that has room for them. Ownership of the brokerage stays with the account that pays.`,
    },
    {
      id: "international",
      question: "I am outside Australia. What will I be charged?",
      answer:
        "Checkout is created in AUD. Australian customers pay 10% GST on top of the ex-GST plan price. The private listing is A$249 including GST in Australia, and the ex-GST amount elsewhere. Customers outside Australia pay no GST. Other currencies on this page are approximate. Stripe confirms the final amount in the currency you pay at checkout.",
    },
    {
      id: "support",
      question: "How do I get help with billing or a larger firm?",
      answer: `Use the contact page or email ${CONTACT_EMAIL}. Hours are Monday to Friday, 9am–5pm AEST. Broker messages that mention Broker are answered within one business day. Firms that need more than ${scale().standardAllowance} live listings or ${scale().seats} people should write to us. This page will not invent a custom price.`,
    },
  ];
}

/** Australian checkout amounts for structured data. Prices are GST-inclusive catalogue totals. */
export function pricingOfferCatalog() {
  const offers = [...BROKER_SUBSCRIPTION_OFFERS, PRIVATE_SELLER_OFFER];
  return {
    "@context": "https://schema.org",
    "@type": "OfferCatalog",
    name: "Utopia.Broker pricing",
    url: "https://utopia.broker/pricing",
    itemListElement: offers.map((offer) => {
      const price = offerPriceInCountry(offer, "AU");
      const description =
        offer.kind === "sub"
          ? `${offer.standardAllowance} active listing slots and ${offer.seats} user seats. Monthly, including GST in Australia. Annual billing is not offered.`
          : `One business listing for ${offer.publicationDays} days, including GST in Australia. No automatic renewal.`;
      return {
        "@type": "Offer",
        name: offer.name,
        price: (price.includingTax / 100).toFixed(2),
        priceCurrency: "AUD",
        url: "https://utopia.broker/pricing",
        description,
      };
    }),
  };
}
