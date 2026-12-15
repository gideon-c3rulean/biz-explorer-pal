import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { DEAL_PACK_OFFER, offerPriceInCountry } from "../src/lib/commerce-catalogue";
import { verifiedCheckout } from "../src/lib/billing/verified-payment";
import {
  DEAL_PACK_COPY,
  DEAL_PACK_GENERATION_HOURLY_LIMIT,
  canGenerateDealPack,
  claimFreeDealPackCredit,
  createDealPackCreditLedger,
  dealPackAction,
  dealPackNotice,
  type DealPackAccount,
  type FreeDealPackCredit,
} from "../src/lib/deal-pack-entitlement";

const userId = "af86a47f-e4df-43bd-a84c-7cdf44d4384a";
const listingA = "11111111-1111-4111-8111-111111111111";
const listingB = "22222222-2222-4222-8222-222222222222";
const unused: FreeDealPackCredit = { usedAt: null, listingId: null };

function account(overrides: Partial<DealPackAccount> = {}): DealPackAccount {
  return {
    id: userId,
    emailVerified: true,
    planActive: false,
    freeCredit: unused,
    ...overrides,
  };
}

describe("canGenerateDealPack", () => {
  test("reason codes cover the free credit, a paid pack, a missing plan and a further purchase", () => {
    expect(canGenerateDealPack(account(), { id: listingA, paidDealPack: false })).toEqual({
      allowed: true,
      reason: "free_credit",
    });
    expect(
      canGenerateDealPack(account({ emailVerified: false }), { id: listingA, paidDealPack: false })
        .reason,
    ).toBe("needs_email");
    expect(
      canGenerateDealPack(
        account({ freeCredit: { usedAt: "2026-12-15T00:00:00.000Z", listingId: listingA } }),
        {
          id: listingA,
          paidDealPack: false,
        },
      ),
    ).toEqual({ allowed: true, reason: "free_credit" });
    expect(
      canGenerateDealPack(
        account({ freeCredit: { usedAt: "2026-12-15T00:00:00.000Z", listingId: listingA } }),
        {
          id: listingB,
          paidDealPack: false,
        },
      ).reason,
    ).toBe("needs_plan");
    expect(
      canGenerateDealPack(
        account({
          planActive: true,
          freeCredit: { usedAt: "2026-12-15T00:00:00.000Z", listingId: listingA },
        }),
        { id: listingB, paidDealPack: false },
      ),
    ).toEqual({ allowed: false, reason: "needs_purchase" });
    expect(
      canGenerateDealPack(
        account({ emailVerified: false, planActive: false, freeCredit: unused }),
        {
          id: listingA,
          paidDealPack: true,
        },
      ),
    ).toEqual({ allowed: true, reason: "paid_deal_pack" });
    expect(
      canGenerateDealPack(account({ planActive: true }), { id: listingA, paidDealPack: true })
        .reason,
    ).toBe("paid_deal_pack");
  });

  test("a paid pack is not spent against the free credit, and a missing row does not invent one", () => {
    const paid = canGenerateDealPack(account({ planActive: true }), {
      id: listingA,
      paidDealPack: true,
    });
    expect(paid.reason).toBe("paid_deal_pack");
    expect(
      canGenerateDealPack(account({ freeCredit: null, planActive: true }), {
        id: listingB,
        paidDealPack: false,
      }).reason,
    ).toBe("needs_purchase");
    expect(
      canGenerateDealPack(account({ freeCredit: null }), { id: listingB, paidDealPack: false })
        .reason,
    ).toBe("needs_plan");
    expect(dealPackAction({ allowed: false, reason: "needs_plan" }, false)).toBe("wait");
    expect(dealPackAction({ allowed: false, reason: "needs_plan" }, true)).toBe("plans");
    expect(dealPackAction({ allowed: false, reason: "needs_purchase" }, true)).toBe("buy");
    expect(dealPackAction({ allowed: true, reason: "free_credit" }, true)).toBe("generate");
    expect(
      dealPackNotice({ credit: unused, planActive: false, planKnown: true, emailVerified: true }),
    ).toBe("free");
    expect(
      dealPackNotice({
        credit: { usedAt: "2026-12-15T00:00:00.000Z", listingId: listingA },
        planActive: false,
        planKnown: true,
        emailVerified: true,
      }),
    ).toBe("upsell");
    expect(
      dealPackNotice({
        credit: { usedAt: "2026-12-15T00:00:00.000Z", listingId: listingA },
        planActive: true,
        planKnown: true,
        emailVerified: true,
      }),
    ).toBe("hidden");
    expect(
      dealPackNotice({ credit: unused, planActive: true, planKnown: true, emailVerified: true }),
    ).toBe("hidden");
  });

  test("a paid plan cannot use the credit, and a lapse restores an unused credit", () => {
    const used: FreeDealPackCredit = { usedAt: "2026-12-15T00:00:00.000Z", listingId: listingA };
    expect(
      canGenerateDealPack(account({ planActive: true, freeCredit: unused }), {
        id: listingA,
        paidDealPack: false,
      }),
    ).toEqual({ allowed: false, reason: "needs_purchase" });
    expect(
      canGenerateDealPack(account({ planActive: true, freeCredit: used }), {
        id: listingA,
        paidDealPack: false,
      }),
    ).toEqual({ allowed: false, reason: "needs_purchase" });
    expect(
      canGenerateDealPack(account({ planActive: false, freeCredit: unused }), {
        id: listingA,
        paidDealPack: false,
      }),
    ).toEqual({
      allowed: true,
      reason: "free_credit",
    });
    expect(
      canGenerateDealPack(account({ planActive: false, freeCredit: used }), {
        id: listingA,
        paidDealPack: false,
      }),
    ).toEqual({
      allowed: true,
      reason: "free_credit",
    });
    expect(
      canGenerateDealPack(account({ planActive: false, freeCredit: used }), {
        id: listingB,
        paidDealPack: false,
      }).reason,
    ).toBe("needs_plan");
  });

  test("one credit binds to a single listing when claims run together", async () => {
    const ledger = createDealPackCreditLedger();
    const results = await Promise.all(
      Array.from({ length: 40 }, (_, index) => ledger.claim(index % 2 === 0 ? listingA : listingB)),
    );
    const fresh = results.filter((result) => result.ok && result.freshlyConsumed);
    expect(fresh).toHaveLength(1);
    const bound = fresh[0]?.ok ? fresh[0].credit.listingId : null;
    expect(bound === listingA || bound === listingB).toBe(true);
    expect(results.filter((result) => !result.ok)).toHaveLength(20);
    expect(
      results
        .filter((result) => result.ok)
        .every((result) => result.ok && result.credit.listingId === bound),
    ).toBe(true);

    const sameListing = createDealPackCreditLedger();
    const rebuilds = await Promise.all(
      Array.from({ length: 12 }, () => sameListing.claim(listingA)),
    );
    expect(rebuilds.filter((result) => result.ok && result.freshlyConsumed)).toHaveLength(1);
    expect(rebuilds.every((result) => result.ok)).toBe(true);
  });

  test("a deleted listing does not restore the credit", () => {
    const spent = claimFreeDealPackCredit(
      { usedAt: "2026-12-15T00:00:00.000Z", listingId: null },
      listingB,
      "later",
    );
    expect(spent.ok).toBe(false);
  });
});

describe("paid Deal Pack fulfilment stays on the catalogue webhook path", () => {
  const paid = {
    payment_status: "paid",
    currency: "aud",
    amount_total: 16390,
    metadata: {
      user_id: userId,
      plan_code: "deal_pack",
      plan_kind: "single",
      standard: "1",
      boosted: "0",
      amount_cents: "16390",
      currency: "AUD",
      country_code: "AU",
      catalogue_version: "2026-12",
      listing_id: listingA,
    },
  };

  test("checkout verification and catalogue totals are unchanged", () => {
    expect(DEAL_PACK_OFFER.priceAudCentsExTax).toBe(14900);
    expect(offerPriceInCountry(DEAL_PACK_OFFER, "AU").includingTax).toBe(16390);
    expect(offerPriceInCountry(DEAL_PACK_OFFER, "GB").includingTax).toBe(14900);
    const verified = verifiedCheckout(paid);
    expect(verified.plan_code).toBe("deal_pack");
    expect(verified.amount_cents).toBe(16390);
    expect(verified.listing_id).toBe(listingA);
    expect(
      verifiedCheckout({
        ...paid,
        amount_total: 14900,
        metadata: { ...paid.metadata, amount_cents: "14900", country_code: "NZ" },
      }).amount_cents,
    ).toBe(14900);
  });

  test("the webhook still hands a paid Deal Pack to apply_commerce_event", () => {
    const webhook = readFileSync("src/routes/api/public/stripe-webhook.ts", "utf8");
    const fulfilment = readFileSync(
      "supabase/migrations/20261214143000_broker_products.sql",
      "utf8",
    );
    const freeCredit = readFileSync(
      "supabase/migrations/20261215122000_free_deal_pack_credit.sql",
      "utf8",
    );
    expect(webhook).toContain("apply_commerce_event");
    expect(webhook).toContain("listing_id: m.listing_id ?? null");
    expect(fulfilment).toContain("WHEN 'deal_pack' THEN ARRAY[14900,16390]");
    expect(fulfilment).toContain(
      "INSERT INTO public.deal_pack_entitlements(user_id,listing_id,stripe_session_id)",
    );
    expect(fulfilment).toContain(
      "IF NOT public.broker_plan_is_active(uid) THEN RAISE EXCEPTION 'An active broker plan is required'",
    );
    expect(freeCredit).not.toContain("apply_broker_product");
    expect(freeCredit).not.toContain("apply_commerce_event");
    expect(freeCredit).not.toContain("14900");
    expect(freeCredit).toContain("broker_plan_is_active");
    expect(freeCredit).toContain("free_deal_pack_used");
    expect(freeCredit).toContain("upsell_viewed");
    expect(freeCredit).toContain("FOR UPDATE");
    expect(freeCredit).toContain("PRIMARY KEY");
    expect(freeCredit).toContain("GRANT SELECT ON public.deal_pack_credits TO authenticated");
    expect(freeCredit).not.toContain("GRANT INSERT");
    expect(freeCredit).not.toContain("GRANT UPDATE");
    expect(freeCredit).toContain(`>= ${DEAL_PACK_GENERATION_HOURLY_LIMIT}`);
    expect(freeCredit).toContain(DEAL_PACK_COPY.rateLimit);
    expect(freeCredit).toContain(
      "INSERT INTO public.deal_pack_credits (user_id)\nSELECT id FROM auth.users",
    );
    expect(readFileSync("drizzle/migrations/0027_free_deal_pack_credit.sql", "utf8")).toBe(
      freeCredit,
    );
  });
});
