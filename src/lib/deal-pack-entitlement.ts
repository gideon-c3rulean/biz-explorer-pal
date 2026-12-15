/**
 * The only Deal Pack gate. Deal Desk uses it, and a paste-a-listing flow should
 * import canGenerateDealPack rather than inventing a second decision.
 * Consumption of the one free credit is a separate server-owned database claim.
 */
export const DEAL_PACK_ASSET_KINDS = ["financials", "teaser", "im"] as const;
export type DealPackAssetKind = (typeof DEAL_PACK_ASSET_KINDS)[number];

export const DEAL_PACK_REASONS = [
  "free_credit",
  "paid_deal_pack",
  "needs_plan",
  "needs_purchase",
  "needs_email",
] as const;
export type DealPackReason = (typeof DEAL_PACK_REASONS)[number];

/** Matches reserve_deal_pack_generation. Drafts, not purchases. */
export const DEAL_PACK_GENERATION_HOURLY_LIMIT = 10;

export const FREE_DEAL_PACK_USED_EVENT = "free_deal_pack_used";
export const UPSELL_VIEWED_EVENT = "upsell_viewed";

export const DEAL_PACK_COPY = {
  headline: "Your first Deal Pack is free",
  detail:
    "It covers the indicative valuation summary, teaser and information memorandum for one listing. It is not a formal valuation, and it does not guarantee a buyer.",
  used: "Your free Deal Pack has been used.",
  upsell:
    "Solo, Growth or Scale is required for another Deal Pack. Further Deal Packs are bought at the current catalogue price.",
  email: "Confirm your email before the free Deal Pack can be used.",
  plansCta: "See Solo, Growth and Scale",
  freeTier:
    "Your first Deal Pack is free: an indicative valuation summary, teaser and information memorandum for one listing",
  pricingFreeLine: "The first Deal Pack is free on a free account, for one listing",
  pricingPaidLine: "Solo, Growth and Scale buy Deal Packs at this price",
  pricingIntro:
    "The first Deal Pack is free on a free account, for one listing. Solo, Growth and Scale do not receive that credit; they buy Deal Packs at the price on the card. The data room and valuation widget need an active Solo, Growth or Scale plan. Australian prices include 10% GST. Other countries pay the ex-GST amount. No buyer or sale is guaranteed.",
  pricingFootnote:
    "The Deal Pack button opens Deal Desk, where you choose the listing. The first Deal Pack on a free account does not charge you. Further Deal Packs are paid in Deal Desk at the price on this card. This card does not take payment.",
  buyRequired:
    "A Deal Pack is required for this listing before the valuation summary, teaser and information memorandum can be prepared.",
  rateLimit: "Deal Pack generation is limited to 10 drafts an hour. Try again later.",
} as const;

export type DealPackAccess = {
  allowed: boolean;
  reason: DealPackReason;
};

export type FreeDealPackCredit = {
  usedAt: string | null;
  listingId: string | null;
};

export type DealPackAccount = {
  id: string;
  emailVerified: boolean;
  /** Current Solo, Growth or Scale period. Historical or unpaid plans are not active. */
  planActive: boolean;
  /** Null when this account has no credit row. A row is one credit, used or not. */
  freeCredit: FreeDealPackCredit | null;
};

export type DealPackTarget = {
  id: string;
  /** True only when a paid catalogue Deal Pack has been fulfilled for this listing. */
  paidDealPack: boolean;
};

export function isDealPackAssetKind(kind: string): kind is DealPackAssetKind {
  return (DEAL_PACK_ASSET_KINDS as readonly string[]).includes(kind);
}

function creditCovers(credit: FreeDealPackCredit, listingId: string) {
  return credit.listingId === listingId && (credit.usedAt !== null || credit.listingId !== null);
}

function creditUnused(credit: FreeDealPackCredit) {
  return credit.usedAt === null && credit.listingId === null;
}

/**
 * Commercial decision for preparing the valuation summary, teaser and IM.
 *
 * The free credit belongs only to an account with no active Solo, Growth or
 * Scale plan. `free_credit` is returned when that is true and this listing is
 * the one the credit covers: still unused, or already bound to this listing so
 * the rest of that pack can be drafted. A paid plan never receives
 * `free_credit` and must buy a Deal Pack. Subscribing does not spend or delete
 * an unused credit; if the plan later lapses, that unused credit can be used.
 * A credit already used stays used and does not move to another listing.
 * needs_email blocks only an unused credit on a free account.
 */
export function canGenerateDealPack(
  user: DealPackAccount,
  listing: DealPackTarget,
): DealPackAccess {
  if (listing.paidDealPack) return { allowed: true, reason: "paid_deal_pack" };
  const credit = user.freeCredit;
  const coversThisListing = Boolean(credit && creditCovers(credit, listing.id));
  const unused = Boolean(credit && creditUnused(credit));
  if (!user.planActive && (unused || coversThisListing)) {
    if (unused && !user.emailVerified) return { allowed: false, reason: "needs_email" };
    return { allowed: true, reason: "free_credit" };
  }
  if (!user.planActive) return { allowed: false, reason: "needs_plan" };
  return { allowed: false, reason: "needs_purchase" };
}

export function dealPackDenialMessage(reason: DealPackReason) {
  if (reason === "needs_email") return DEAL_PACK_COPY.email;
  if (reason === "needs_plan") return `${DEAL_PACK_COPY.used} ${DEAL_PACK_COPY.upsell}`;
  return DEAL_PACK_COPY.buyRequired;
}

export type DealPackAction = "generate" | "buy" | "plans" | "email" | "wait";

/** Button for one listing. Unknown plan state does not offer the free credit or a charge. */
export function dealPackAction(decision: DealPackAccess, planKnown: boolean): DealPackAction {
  if (
    !planKnown &&
    (decision.reason === "free_credit" ||
      decision.reason === "needs_email" ||
      decision.reason === "needs_plan" ||
      decision.reason === "needs_purchase")
  ) {
    return "wait";
  }
  if (decision.allowed) return "generate";
  if (decision.reason === "needs_purchase") return "buy";
  if (decision.reason === "needs_plan") return "plans";
  if (decision.reason === "needs_email") return "email";
  return "wait";
}

export type DealPackNoticeKind = "hidden" | "free" | "email" | "used" | "upsell" | "unknown";

export function dealPackNotice(input: {
  credit: FreeDealPackCredit | null;
  planActive: boolean;
  planKnown: boolean;
  emailVerified: boolean;
}): DealPackNoticeKind {
  if (!input.planKnown || input.planActive || !input.credit) return "hidden";
  if (creditUnused(input.credit)) return input.emailVerified ? "free" : "email";
  return "upsell";
}

export type ClaimResult =
  | { ok: true; credit: FreeDealPackCredit; freshlyConsumed: boolean }
  | { ok: false; reason: "already_used" | "missing" };

/**
 * Same predicate as consume_free_deal_pack_credit: the row binds to one listing.
 * A later claim for that listing is a rebuild. Any other listing loses.
 * Callers must hold the row lock before applying the result, or two readers can both win.
 */
export function claimFreeDealPackCredit(
  credit: FreeDealPackCredit | null,
  listingId: string,
  now: string,
): ClaimResult {
  if (!credit) return { ok: false, reason: "missing" };
  if (credit.listingId && credit.listingId !== listingId)
    return { ok: false, reason: "already_used" };
  if (credit.usedAt && credit.listingId !== listingId) return { ok: false, reason: "already_used" };
  if (credit.listingId === listingId && credit.usedAt) {
    return { ok: true, credit, freshlyConsumed: false };
  }
  return { ok: true, freshlyConsumed: true, credit: { usedAt: now, listingId } };
}

/** Serialises claims the way SELECT … FOR UPDATE does inside one database transaction. */
export function createDealPackCreditLedger(now = "2026-12-15T00:00:00.000Z") {
  let credit: FreeDealPackCredit = { usedAt: null, listingId: null };
  let chain = Promise.resolve();
  return {
    claim(listingId: string) {
      const run = chain.then(() => {
        const result = claimFreeDealPackCredit(credit, listingId, now);
        if (result.ok) credit = result.credit;
        return result;
      });
      chain = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    },
  };
}

export function parseDealPackCredit(value: unknown): FreeDealPackCredit | null {
  if (!value || typeof value !== "object") return null;
  const row = value as { used_at?: unknown; listing_id?: unknown };
  const usedAt = row.used_at === null || typeof row.used_at === "string" ? row.used_at : undefined;
  const listingId =
    row.listing_id === null || typeof row.listing_id === "string" ? row.listing_id : undefined;
  if (usedAt === undefined || listingId === undefined) return null;
  return { usedAt, listingId };
}

export function parsePlanActive(value: unknown) {
  if (!value || typeof value !== "object") return false;
  return (value as { planActive?: unknown }).planActive === true;
}
