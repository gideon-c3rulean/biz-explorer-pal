import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { DEAL_PACK_COPY } from "../src/lib/deal-pack-entitlement";
import {
  dealPackCountCopy,
  FOUNDING_PROOF_COPY,
  FOUNDING_PROOF_MINIMUM,
  inventoryBesideFounding,
  showFoundingProof,
} from "../src/lib/founding-proof";

const supabaseSql = readFileSync(
  new URL("../supabase/migrations/20261216092000_founding_broker_proof.sql", import.meta.url),
  "utf8",
);
const drizzleSql = readFileSync(
  new URL("../drizzle/migrations/0032_founding_broker_proof.sql", import.meta.url),
  "utf8",
);

describe("founding proof threshold", () => {
  test("a catalogue under 10 real records shows the section", () => {
    expect(FOUNDING_PROOF_MINIMUM).toBe(10);
    expect(showFoundingProof(0)).toBe(true);
    expect(showFoundingProof(1)).toBe(true);
    expect(showFoundingProof(9)).toBe(true);
  });

  test("10 real records is a normal catalogue", () => {
    expect(showFoundingProof(10)).toBe(false);
    expect(showFoundingProof(11)).toBe(false);
  });

  test("an unknown count does not claim the catalogue is empty", () => {
    expect(showFoundingProof(null)).toBe(false);
    expect(showFoundingProof(Number.NaN)).toBe(false);
    expect(showFoundingProof(-1)).toBe(false);
    expect(showFoundingProof(1.5)).toBe(false);
  });
});

describe("real items stay beside the founding section", () => {
  test("0, 1, 9 and 10 visible items are all returned", () => {
    for (const count of [0, 1, 9, 10]) {
      const items = Array.from({ length: count }, (_, index) => ({ id: `listing-${index}` }));
      const presentation = inventoryBesideFounding(items, count);
      expect(presentation.items).toBe(items);
      expect(presentation.items).toHaveLength(count);
      expect(presentation.showSection).toBe(count < 10);
    }
  });

  test("a filtered page still renders the real matches it was given", () => {
    const matches = [{ id: "cafe" }, { id: "workshop" }];
    const presentation = inventoryBesideFounding(matches, 4);
    expect(presentation.showSection).toBe(true);
    expect(presentation.items).toEqual(matches);
  });
});

describe("Deal Pack count stays hidden at zero", () => {
  test("zero and unreadable counts produce no sentence", () => {
    expect(dealPackCountCopy(0)).toBeNull();
    expect(dealPackCountCopy(null)).toBeNull();
    expect(dealPackCountCopy(-3)).toBeNull();
    expect(dealPackCountCopy(1.2)).toBeNull();
  });

  test("a positive count is written in Australian English", () => {
    expect(dealPackCountCopy(1)).toBe("1 Deal Pack has been generated.");
    expect(dealPackCountCopy(1000)).toBe("1,000 Deal Packs have been generated.");
  });
});

describe("founding copy keeps the existing limits", () => {
  test("the Deal Pack and valuation lines keep their warnings", () => {
    expect(FOUNDING_PROOF_COPY.dealPackDetail).toContain(DEAL_PACK_COPY.pricingFreeLine);
    expect(FOUNDING_PROOF_COPY.dealPackDetail).toContain("not a formal valuation");
    expect(FOUNDING_PROOF_COPY.dealPackDetail).toContain("does not guarantee a buyer");
    expect(FOUNDING_PROOF_COPY.valuationDetail).toContain("not a formal valuation");
    expect(FOUNDING_PROOF_COPY.intro.toLowerCase()).not.toContain("australia only");
  });
});

describe("Deal Pack count migration", () => {
  test("the supabase and drizzle files are the same count-only function", () => {
    expect(drizzleSql).toBe(supabaseSql);
    expect(supabaseSql).toContain("SECURITY DEFINER");
    expect(supabaseSql).toContain("SET search_path = public");
    expect(supabaseSql).toContain("RETURNS integer");
    expect(supabaseSql).toContain("count(DISTINCT e.listing_id)");
    expect(supabaseSql).toContain("This is a demonstration listing created to showcase");
    expect(supabaseSql).toContain("'financials', 'teaser', 'im'");
    expect(supabaseSql).toContain(
      "REVOKE ALL ON TABLE public.deal_pack_generation_events FROM PUBLIC, anon, authenticated",
    );
    expect(supabaseSql).toContain(
      "GRANT EXECUTE ON FUNCTION public.generated_deal_pack_count() TO anon, authenticated, service_role",
    );
    expect(supabaseSql).not.toContain("GRANT SELECT");
    expect(supabaseSql).not.toContain("UPDATE public.listings");
    expect(supabaseSql).not.toContain("ALTER TABLE public.listings");
  });
});
