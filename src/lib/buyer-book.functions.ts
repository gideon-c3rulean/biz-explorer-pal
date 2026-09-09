import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Buyer book — a broker's own buyer mandates, imported in bulk and scored
 * instantly against every listing they own.
 */

export type BuyerRow = {
  id: string;
  label: string;
  buyer_type: string;
  industries: string[];
  countries: string[];
  locations: string[];
  min_price_cents: number | null;
  max_price_cents: number | null;
  min_ebitda_cents: number | null;
  contact_email: string | null;
  notes: string | null;
  active: boolean;
};

export type BookMatch = {
  listing_id: string;
  listing_title: string;
  listing_slug: string;
  criteria_id: string;
  label: string;
  buyer_type: string;
  contact_email: string | null;
  score: number;
};

const str = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const arr = (v: unknown, n: number) =>
  (Array.isArray(v) ? v : []).map((x) => str(x, 60)).filter(Boolean).slice(0, n);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : null);

type Draft = {
  label: string;
  buyer_type: string;
  industries: string[];
  countries: string[];
  locations: string[];
  min_price_cents: number | null;
  max_price_cents: number | null;
  min_ebitda_cents: number | null;
  contact_email: string;
  notes: string;
};

/** Bulk-import buyer mandates from an uploaded list. */
export const importBuyers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { buyers: Draft[] }) => {
    const buyers = (input?.buyers ?? []).slice(0, 500).map((b) => ({
      label: str(b.label, 120),
      buyer_type: str(b.buyer_type, 40) || "individual",
      industries: arr(b.industries, 8),
      countries: arr(b.countries, 8),
      locations: arr(b.locations, 8),
      min_price_cents: num(b.min_price_cents),
      max_price_cents: num(b.max_price_cents),
      min_ebitda_cents: num(b.min_ebitda_cents),
      contact_email: str(b.contact_email, 160),
      notes: str(b.notes, 600),
    }));
    const valid = buyers.filter((b) => b.label);
    if (!valid.length) throw new Error("No buyers found in that file — each row needs a name or an email.");
    return { buyers: valid };
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: rows, error } = await supabase
      .from("buyer_criteria")
      .insert(data.buyers.map((b) => ({ ...b, user_id: userId, active: true })))
      .select("id");
    if (error) throw new Error(error.message);
    return { imported: rows?.length ?? 0 };
  });

/** The caller's buyer book plus their listings. */
export const getBuyerBook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data: buyers }, { data: listings }] = await Promise.all([
      supabase
        .from("buyer_criteria")
        .select(
          "id, label, buyer_type, industries, countries, locations, min_price_cents, max_price_cents, min_ebitda_cents, contact_email, notes, active",
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(500),
      supabase
        .from("listings")
        .select("id, title, slug, industry, country, price_cents, status")
        .eq("owner_id", userId)
        .in("status", ["active", "draft"])
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    return { buyers: (buyers ?? []) as BuyerRow[], listings: listings ?? [] };
  });

/** Score every buyer in the book against every listing the caller owns. */
export const matchBook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<BookMatch[]> => {
    const { supabase, userId } = context;
    const { data: mine } = await supabase.from("buyer_criteria").select("id").eq("user_id", userId).eq("active", true);
    const ownIds = new Set((mine ?? []).map((r: { id: string }) => r.id));
    if (!ownIds.size) return [];

    const { data: listings } = await supabase
      .from("listings")
      .select("id, title, slug")
      .eq("owner_id", userId)
      .in("status", ["active", "draft"])
      .order("created_at", { ascending: false })
      .limit(25);

    const out: BookMatch[] = [];
    for (const l of listings ?? []) {
      const { data: rows } = await supabase.rpc("match_buyers_for_listing", { _listing_id: l.id });
      for (const r of (rows ?? []) as { criteria_id: string; label: string; buyer_type: string; score: number }[]) {
        if (!ownIds.has(r.criteria_id) || r.score < 40) continue;
        out.push({
          listing_id: l.id,
          listing_title: l.title,
          listing_slug: l.slug,
          criteria_id: r.criteria_id,
          label: r.label,
          buyer_type: r.buyer_type,
          contact_email: null,
          score: r.score,
        });
      }
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 300);
  });
