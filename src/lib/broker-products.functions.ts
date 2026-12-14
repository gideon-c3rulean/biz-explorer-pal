import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { INDUSTRIES } from "@/lib/plans";
import { indicativeValuation, type ValuationGrowth } from "@/lib/indicative-valuation";

const ndaText =
  "I agree to keep the documents for this listing confidential, to use them only to evaluate a possible purchase, and not to contact the business's staff, suppliers or customers without the broker's agreement.";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as {
    from(table: string): {
      select(columns: string): any;
      insert(row: Record<string, unknown>): Promise<{ error: { message: string } | null }>;
      upsert(row: Record<string, unknown>, options: { onConflict: string }): Promise<{ error: { message: string } | null }>;
    };
    rpc: typeof supabaseAdmin.rpc;
    storage: typeof supabaseAdmin.storage;
  };
}

export const loadBrokerEntitlements = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("broker_entitlements");
    if (error) throw new Error(error.message);
    return data as { planCode: string | null; planActive: boolean; addons: string[]; dealPackListingIds: string[] };
  });

export const valuationWidgetStatus = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ brokerId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: active, error } = await db.rpc("broker_addon_is_active", { p_user_id: data.brokerId, p_code: "valuation_widget_monthly" });
    if (error) throw new Error(error.message);
    const { data: profile } = await db.from("public_profiles").select("company_name, full_name").eq("user_id", data.brokerId).maybeSingle();
    return { active: Boolean(active), firmName: profile?.company_name || profile?.full_name || "This brokerage" };
  });

export const saveSellerLead = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z.object({
      brokerId: z.string().uuid(),
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(255),
      industry: z.string().refine((value) => INDUSTRIES.includes(value)),
      profit: z.number().positive().max(1_000_000_000),
      years: z.number().min(0).max(100),
      independence: z.number().min(0).max(100),
      growth: z.enum(["declining", "stable", "growing"]),
    }).parse(input),
  )
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: active, error } = await db.rpc("broker_addon_is_active", { p_user_id: data.brokerId, p_code: "valuation_widget_monthly" });
    if (error) throw new Error(error.message);
    if (!active) throw new Error("This valuation form is not available.");
    const range = indicativeValuation({ industry: data.industry, profit: data.profit, years: data.years, independence: data.independence, growth: data.growth as ValuationGrowth });
    if (!range) throw new Error("Enter a profit figure to see an indicative range.");
    const { error: saveError } = await db.from("seller_leads").insert({
      broker_id: data.brokerId, name: data.name, email: data.email, industry: data.industry,
      profit_minor: Math.round(data.profit * 100), range_low: Math.round(range.low * 100), range_high: Math.round(range.high * 100),
    });
    if (saveError) throw new Error("The lead could not be saved.");
    return { low: range.low, high: range.high, notice: "This range is indicative. It is not a formal valuation." };
  });

export const listSellerLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await admin();
    const { data, error } = await db.from("seller_leads").select("id, name, email, industry, profit_minor, range_low, range_high, created_at").eq("broker_id", context.userId).order("created_at", { ascending: false }).limit(50);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const dataRoomState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ listingId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: listing } = await db.from("listings").select("id, owner_id, title").eq("id", data.listingId).maybeSingle();
    if (!listing) throw new Error("Listing not found.");
    const { data: open } = await db.rpc("broker_addon_is_active", { p_user_id: listing.owner_id, p_code: "data_room_monthly" });
    if (!open) return { available: false as const, documents: [], accepted: false, views: [] };
    const owner = listing.owner_id === context.userId;
    const { data: accepted } = await db.from("data_room_nda_acceptances").select("id").eq("listing_id", data.listingId).eq("user_id", context.userId).maybeSingle();
    const { data: documents } = await db.from("data_room_documents").select("id, file_name, created_at").eq("listing_id", data.listingId).order("created_at", { ascending: false });
    let views: { document_id: string; viewer_id: string; viewed_at: string }[] = [];
    if (owner && documents?.length) {
      const { data: log } = await db.from("data_room_views").select("document_id, viewer_id, viewed_at").in("document_id", documents.map((row: { id: string }) => row.id)).order("viewed_at", { ascending: false }).limit(100);
      views = log ?? [];
    }
    return { available: true as const, owner, accepted: owner || Boolean(accepted), undertaking: ndaText, documents: documents ?? [], views };
  });

export const acceptDataRoomNda = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ listingId: z.string().uuid(), signerName: z.string().trim().min(2).max(120) }).parse(input))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: listing } = await db.from("listings").select("owner_id").eq("id", data.listingId).maybeSingle();
    if (!listing) throw new Error("Listing not found.");
    const { data: open } = await db.rpc("broker_addon_is_active", { p_user_id: listing.owner_id, p_code: "data_room_monthly" });
    if (!open) throw new Error("This document room is not available.");
    if (listing.owner_id === context.userId) return { accepted: true };
    const { error } = await db.from("data_room_nda_acceptances").upsert({ listing_id: data.listingId, user_id: context.userId, signer_name: data.signerName }, { onConflict: "listing_id,user_id" });
    if (error) throw new Error(error.message);
    return { accepted: true };
  });

export const uploadDataRoomFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    listingId: z.string().uuid(),
    fileName: z.string().trim().min(1).max(180),
    contentType: z.string().max(120),
    base64: z.string().min(1).max(12_000_000),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: open } = await db.rpc("broker_addon_is_active", { p_user_id: context.userId, p_code: "data_room_monthly" });
    if (!open) throw new Error("An active Data room add-on is required.");
    const { data: listing } = await db.from("listings").select("id").eq("id", data.listingId).eq("owner_id", context.userId).maybeSingle();
    if (!listing) throw new Error("Listing not found.");
    const safe = data.fileName.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 80);
    const path = `${context.userId}/${data.listingId}/${crypto.randomUUID()}-${safe}`;
    const bytes = Buffer.from(data.base64, "base64");
    if (bytes.byteLength > 8_000_000) throw new Error("Files must be 8MB or smaller.");
    const { error: uploadError } = await db.storage.from("data-room").upload(path, bytes, { contentType: data.contentType, upsert: false });
    if (uploadError) throw new Error(uploadError.message);
    const { error } = await db.from("data_room_documents").insert({ listing_id: data.listingId, owner_id: context.userId, file_name: data.fileName, storage_path: path });
    if (error) throw new Error(error.message);
    return { saved: true };
  });

export const openDataRoomFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ documentId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: document } = await db.from("data_room_documents").select("id, listing_id, owner_id, storage_path, file_name").eq("id", data.documentId).maybeSingle();
    if (!document) throw new Error("Document not found.");
    const { data: open } = await db.rpc("broker_addon_is_active", { p_user_id: document.owner_id, p_code: "data_room_monthly" });
    if (!open) throw new Error("This document room is not available.");
    const owner = document.owner_id === context.userId;
    if (!owner) {
      const { data: accepted } = await db.from("data_room_nda_acceptances").select("id").eq("listing_id", document.listing_id).eq("user_id", context.userId).maybeSingle();
      if (!accepted) throw new Error("Accept the confidentiality undertaking before opening a document.");
      await db.from("data_room_views").insert({ document_id: document.id, viewer_id: context.userId });
    }
    const { data: signed, error } = await db.storage.from("data-room").createSignedUrl(document.storage_path, 60);
    if (error || !signed?.signedUrl) throw new Error("The file could not be opened.");
    return { url: signed.signedUrl, fileName: document.file_name };
  });
