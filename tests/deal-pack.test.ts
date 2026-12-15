import { describe, expect, test } from "bun:test";
import { canGenerateDealPack, type DealPackAccount } from "../src/lib/deal-pack-entitlement";

const listing = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";

function account(overrides: Partial<DealPackAccount> = {}): DealPackAccount {
  return {
    id: "user",
    emailVerified: true,
    planActive: false,
    freeCredit: { usedAt: null, listingId: null },
    ...overrides,
  };
}

describe("purchased Deal Packs stay available", () => {
  test("a lapsed plan does not revoke a Deal Pack that was already purchased", () => {
    expect(
      canGenerateDealPack(account({ planActive: false, emailVerified: false, freeCredit: null }), {
        id: listing,
        paidDealPack: true,
      }),
    ).toEqual({ allowed: true, reason: "paid_deal_pack" });
  });

  test("a purchased pack is not spent as the free credit, even when that credit was used elsewhere", () => {
    expect(
      canGenerateDealPack(
        account({
          planActive: false,
          freeCredit: { usedAt: "2026-01-01T00:00:00.000Z", listingId: other },
        }),
        { id: listing, paidDealPack: true },
      ).reason,
    ).toBe("paid_deal_pack");
  });

  test("the import flow writes documents for a free account's first credit or a paid pack", () => {
    const free = canGenerateDealPack(account(), { id: listing, paidDealPack: false });
    const paid = canGenerateDealPack(account({ planActive: false, freeCredit: null }), {
      id: listing,
      paidDealPack: true,
    });
    const activePlan = canGenerateDealPack(account({ planActive: true }), {
      id: listing,
      paidDealPack: false,
    });
    const lapsedWithoutPack = canGenerateDealPack(account({ freeCredit: null }), {
      id: listing,
      paidDealPack: false,
    });
    expect(free).toEqual({ allowed: true, reason: "free_credit" });
    expect(paid).toEqual({ allowed: true, reason: "paid_deal_pack" });
    expect(activePlan).toEqual({ allowed: false, reason: "needs_purchase" });
    expect(lapsedWithoutPack).toEqual({ allowed: false, reason: "needs_plan" });
  });
});
