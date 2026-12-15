import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import {
  canGenerateDealPack,
  parseDealPackCredit,
  parsePlanActive,
  type DealPackAccess,
  type DealPackReason,
} from "./deal-pack-entitlement";
import { listingIdentity } from "./imports/listing-sheet";
import { extractListingFromHtml, type ExtractedListing } from "./listing-url-extract";
import { importedListingSchema, storedMajor, type ImportedListingInput } from "./listing-url-draft";
import { assertPublicHttpUrl } from "./url-guard";

const urlSchema = z.object({
  url: z.string().trim().url().max(2000),
});

async function consumeUrlImport(supabase: {
  rpc: (fn: "consume_listing_url_import") => PromiseLike<{ error: { message: string } | null }>;
}) {
  const { error } = await supabase.rpc("consume_listing_url_import");
  if (!error) return;
  if (/limit/i.test(error.message)) {
    throw new Error("You have reached the listing URL import limit. Try again in an hour.");
  }
  throw new Error("Listing URL import is not available right now.");
}

function safeImage(value: string | null): string | null {
  if (!value?.startsWith("https://")) return null;
  try {
    assertPublicHttpUrl(value);
    return value;
  } catch {
    return null;
  }
}

type PackClient = {
  auth: {
    getUser: () => Promise<{
      data: { user: { email_confirmed_at?: string | null } | null };
      error: { message: string } | null;
    }>;
  };
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
};

/** Same decision as Deal Desk, without claiming the free credit. A paid pack ignores plan status. */
async function readDealPackDecision(
  supabase: PackClient,
  userId: string,
  listingId: string,
): Promise<DealPackAccess> {
  const { data: allowed, error: packError } = await supabase.rpc("has_deal_pack", {
    p_listing_id: listingId,
  });
  if (packError) throw new Error(packError.message);
  if (allowed) {
    return canGenerateDealPack(
      { id: userId, emailVerified: true, planActive: true, freeCredit: null },
      { id: listingId, paidDealPack: true },
    );
  }
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
  const [creditRes, planRes] = await Promise.all([
    supabase.rpc("my_deal_pack_credit"),
    supabase.rpc("broker_entitlements"),
  ]);
  const emailVerified = Boolean(authData.user?.email_confirmed_at);
  const freeCredit = creditRes.error ? null : parseDealPackCredit(creditRes.data);
  if (planRes.error) {
    throw new Error(
      "Your plan could not be confirmed. Refresh and try again. No Deal Pack was used.",
    );
  }
  return canGenerateDealPack(
    {
      id: userId,
      emailVerified,
      planActive: parsePlanActive(planRes.data),
      freeCredit,
    },
    { id: listingId, paidDealPack: false },
  );
}

function draftSlug(title: string): string {
  const base =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "listing";
  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}

/** Fetch a public listing page and return editable draft fields. Does not create a listing. */
export const readListingUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => urlSchema.parse(input))
  .handler(async ({ data, context }): Promise<ExtractedListing> => {
    await consumeUrlImport(context.supabase);
    const { fetchPublicHtml } = await import("./listing-url-fetch");
    const page = await fetchPublicHtml(data.url);
    return extractListingFromHtml(page.html, page.finalUrl);
  });

export type SavedListingImport = {
  id: string;
  can_generate: boolean;
  deal_pack_reason: DealPackReason;
  details_saved: boolean;
};

/** Save the reviewed fields as a free private draft. Publication and Deal Pack PDFs stay gated. */
export const saveImportedListing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => importedListingSchema.parse(input))
  .handler(async ({ data, context }): Promise<SavedListingImport> => {
    assertPublicHttpUrl(data.source_url);
    const image = safeImage(data.image_url);
    const identity = listingIdentity({
      title: data.title,
      country: data.country,
      location_city: data.location_city || null,
    });
    const existing: { title: string; country: string; location_city: string | null }[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data: page, error: existingError } = await context.supabase
        .from("listings")
        .select("title, country, location_city")
        .eq("owner_id", context.userId)
        .eq("country", data.country)
        .order("id")
        .range(offset, offset + 999);
      if (existingError)
        throw new Error("Existing listings could not be checked. No draft was saved.");
      existing.push(...(page ?? []));
      if ((page?.length ?? 0) < 1000) break;
      if (offset >= 20000)
        throw new Error(
          "Your inventory is too large to check for a duplicate. No draft was saved.",
        );
    }
    if (existing.some((row) => listingIdentity(row) === identity)) {
      throw new Error(
        "A listing with this title, country and city already exists in your account.",
      );
    }

    const price = storedMajor(data.price_major, data.country);
    const { data: id, error } = await context.supabase.rpc("create_listing_draft", {
      p_listing: {
        title: data.title,
        slug: draftSlug(data.title),
        summary: data.summary || null,
        description: data.description || null,
        industry: data.industry,
        country: data.country,
        price_label: data.price_label || null,
        price_cents: price,
        location_city: data.location_city || null,
        location_state: data.location_state || null,
        image_url: image,
        images: image ? [image] : [],
        is_franchise: false,
        is_confidential: false,
      },
    });
    if (error || !id) throw new Error(error?.message ?? "The draft could not be saved.");
    await import("./owner-alerts.server")
      .then((mod) => mod.notifyFirstListingForUser(context.userId, 1))
      .catch((alertError: unknown) => {
        console.error("Owner first-listing alert failed.", {
          name: alertError instanceof Error ? alertError.name : "Error",
        });
      });

    const { error: updateError } = await context.supabase
      .from("listings")
      .update({
        source_url: data.source_url,
        revenue_cents: storedMajor(data.revenue_major, data.country),
        ebitda_cents: storedMajor(data.ebitda_major, data.country),
        employees: data.employees,
        established_year: data.established_year,
      })
      .eq("id", id)
      .eq("owner_id", context.userId);

    const decision = await readDealPackDecision(
      context.supabase as unknown as PackClient,
      context.userId,
      id,
    );

    return {
      id,
      can_generate:
        decision.allowed &&
        (decision.reason === "free_credit" || decision.reason === "paid_deal_pack"),
      deal_pack_reason: decision.reason,
      details_saved: !updateError,
    };
  });

export type { ImportedListingInput };
