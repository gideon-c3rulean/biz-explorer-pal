import { createServerFn } from "@tanstack/react-start";
import { createPublicClient } from "./public-listings.functions";
import { publicInventoryOrFilter } from "./public-listings";

export type FoundingProof = {
  /** Active, non-confidential, non-demonstration listings. Null when the count could not be read. */
  realListingCount: number | null;
  /** Distinct real listings with a generated Deal Pack. Null when the count could not be read. */
  dealPackCount: number | null;
};

function wholeNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) return value;
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
  return null;
}

/** Cached public proof. Returns counts only, never listing or Deal Pack rows. */
export const getFoundingProof = createServerFn({ method: "GET" }).handler(
  async (): Promise<FoundingProof> => {
    try {
      const client = createPublicClient();
      const [listings, packs] = await Promise.all([
        client
          .from("listings")
          .select("id", { count: "exact", head: true })
          .eq("status", "active")
          .eq("is_confidential", false)
          .or(publicInventoryOrFilter()),
        client.rpc("generated_deal_pack_count"),
      ]);
      return {
        realListingCount: listings.error ? null : wholeNumber(listings.count),
        dealPackCount: packs.error ? null : wholeNumber(packs.data),
      };
    } catch (error) {
      console.error(
        "Founding proof read failed",
        error instanceof Error ? error.message : "unknown",
      );
      return { realListingCount: null, dealPackCount: null };
    }
  },
);
