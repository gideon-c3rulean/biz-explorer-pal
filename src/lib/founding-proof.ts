import { DEAL_PACK_COPY } from "./deal-pack-entitlement";

/** Founding proof is shown while the real public catalogue is still this small. */
export const FOUNDING_PROOF_MINIMUM = 10;

export type FoundingPresentation<T> = {
  showSection: boolean;
  items: readonly T[];
};

/**
 * The section is for a catalogue under 10 real published records.
 * An unknown count does not claim the catalogue is empty.
 */
export function showFoundingProof(realCount: number | null): boolean {
  return (
    typeof realCount === "number" &&
    Number.isInteger(realCount) &&
    realCount >= 0 &&
    realCount < FOUNDING_PROOF_MINIMUM
  );
}

/**
 * Real items stay in the list that is rendered. The threshold only decides
 * whether the founding section is shown beside them.
 */
export function inventoryBesideFounding<T>(
  items: readonly T[],
  realCount: number | null,
): FoundingPresentation<T> {
  return { showSection: showFoundingProof(realCount), items };
}

/**
 * A Deal Pack total is shown only when it is a positive whole number.
 * Zero, and any count we could not read, stay off the page.
 */
export function dealPackCountCopy(count: number | null): string | null {
  if (typeof count !== "number" || !Number.isInteger(count) || count <= 0) return null;
  if (count === 1) return "1 Deal Pack has been generated.";
  return `${count.toLocaleString("en-AU")} Deal Packs have been generated.`;
}

export const FOUNDING_PROOF_COPY = {
  heading: "Founding brokers",
  intro:
    "Utopia.Broker is open to business brokers and M&A advisers worldwide. Join as a founding broker and prepare your listings from a free account.",
  importTitle: "Paste a listing URL",
  importDetail: "Read a public listing page and save it as a private draft you can review.",
  importAction: "Paste a listing URL",
  dealPackTitle: "First Deal Pack on a free account",
  dealPackDetail: `${DEAL_PACK_COPY.pricingFreeLine}. ${DEAL_PACK_COPY.detail}`,
  dealPackAction: "Open Deal Desk",
  valuationTitle: "Free indicative valuation",
  valuationDetail:
    "Estimate an indicative earnings-multiple range, in the currency you enter. It is not a formal valuation or financial advice.",
  valuationAction: "Open the free valuation",
  join: "Join as a founding broker",
} as const;
