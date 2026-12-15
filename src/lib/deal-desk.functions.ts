import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  DEAL_PACK_COPY,
  canGenerateDealPack,
  dealPackDenialMessage,
  isDealPackAssetKind,
  parseDealPackCredit,
  parsePlanActive,
} from "@/lib/deal-pack-entitlement";

const MODEL = "google/gemini-3.8-flash";

export type AssetKind = "listing_copy" | "teaser" | "im" | "financials" | "outreach";

const TITLES: Record<AssetKind, string> = {
  listing_copy: "Marketplace listing copy",
  teaser: "Anonymous teaser",
  im: "Information Memorandum",
  financials: "Buyer-ready financials",
  outreach: "Buyer outreach campaign",
};

const PROMPTS: Record<AssetKind, string> = {
  listing_copy:
    "Write a marketplace listing for this business: a punchy headline, a 40-word summary, and a 250-350 word description covering the opportunity, operations, customers and growth. Use clean markdown with headings.",
  teaser:
    "Write a one-page ANONYMOUS teaser for this business. Never reveal the business name, exact address or identifying details. Include: opportunity overview, financial snapshot, key highlights (bullets), buyer profile, and a call to action to sign an NDA. Markdown.",
  im:
    "Write a professional Information Memorandum for this business with these sections: Executive Summary, The Business, Products & Services, Market & Customers, Operations & Team, Financial Overview, Growth Opportunities, Transaction Details, and Disclaimer. Markdown, headings, concise professional tone.",
  financials:
    "Produce a buyer-ready financial section: a normalised P&L summary table, revenue breakdown, EBITDA/SDE calculation with likely add-backs, key ratios, and an indicative valuation range with the multiple used and its reasoning. Flag clearly any figure you have estimated because it was not supplied. Markdown tables.",
  outreach:
    "Write a buyer outreach campaign: (1) a cold email to a strategic acquirer, (2) a cold email to a private buyer, (3) a LinkedIn message, (4) a short social post. Keep the business anonymous. Markdown with headings.",
};

type ListingRow = {
  id: string;
  title: string;
  industry: string;
  country: string;
  summary: string | null;
  description: string | null;
  price_cents: number | null;
  price_label: string | null;
  revenue_cents: number | null;
  ebitda_cents: number | null;
  employees: number | null;
  established_year: number | null;
  location_city: string | null;
  location_state: string | null;
};

function listingBrief(l: ListingRow, extra?: string) {
  const money = (c: number | null) => (c == null ? "not supplied" : `${(c / 100).toLocaleString()} (local currency)`);
  return [
    `Title: ${l.title}`,
    `Industry: ${l.industry}`,
    `Location: ${[l.location_city, l.location_state, l.country].filter(Boolean).join(", ")}`,
    `Asking price: ${l.price_label ?? money(l.price_cents)}`,
    `Annual revenue: ${money(l.revenue_cents)}`,
    `EBITDA: ${money(l.ebitda_cents)}`,
    `Employees: ${l.employees ?? "not supplied"}`,
    `Established: ${l.established_year ?? "not supplied"}`,
    `Summary: ${l.summary ?? "-"}`,
    `Description: ${l.description ?? "-"}`,
    extra ? `Additional notes / raw financials supplied by the broker:\n${extra}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

async function callAi(system: string, user: string): Promise<string> {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) throw new Error("AI is not configured.");
  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (res.status === 429) throw new Error("AI rate limit reached — please try again in a moment.");
  if (res.status === 402) throw new Error("AI credits exhausted. Top up your workspace credits to continue.");
  if (!res.ok) throw new Error(`AI request failed (${res.status})`);
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = json.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error("AI returned an empty response.");
  return content;
}

type AuthClient = {
  auth: { getUser: () => Promise<{ data: { user: { email_confirmed_at?: string | null } | null }; error: { message: string } | null }> };
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string; code?: string } | null }>;
};

async function reserveDealPackGeneration(supabase: AuthClient, listingId: string, kind: string) {
  const reserved = await supabase.rpc("reserve_deal_pack_generation", { p_listing_id: listingId, p_kind: kind });
  if (reserved.error && reserved.error.code !== "PGRST202") throw new Error(reserved.error.message || DEAL_PACK_COPY.rateLimit);
}

async function assertDealPackAccess(supabase: AuthClient, userId: string, listingId: string, kind: string) {
  const { data: allowed, error: packError } = await supabase.rpc("has_deal_pack", { p_listing_id: listingId });
  if (packError) throw new Error(packError.message);
  if (allowed) {
    const paid = canGenerateDealPack(
      { id: userId, emailVerified: true, planActive: true, freeCredit: null },
      { id: listingId, paidDealPack: true },
    );
    await reserveDealPackGeneration(supabase, listingId, kind);
    return { reason: paid.reason, freshlyConsumed: false };
  }
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
  const [creditRes, planRes] = await Promise.all([
    supabase.rpc("my_deal_pack_credit"),
    supabase.rpc("broker_entitlements"),
  ]);
  const emailVerified = Boolean(authData.user?.email_confirmed_at);
  const freeCredit = creditRes.error ? null : parseDealPackCredit(creditRes.data);
  if (planRes.error) throw new Error("Your plan could not be confirmed. Refresh and try again. No Deal Pack was used.");
  const decision = canGenerateDealPack(
    {
      id: userId,
      emailVerified,
      planActive: parsePlanActive(planRes.data),
      freeCredit,
    },
    { id: listingId, paidDealPack: false },
  );
  if (!decision.allowed) throw new Error(dealPackDenialMessage(decision.reason));
  const consumed = await supabase.rpc("consume_free_deal_pack_credit", { p_listing_id: listingId });
  if (consumed.error) throw new Error(consumed.error.message);
  await reserveDealPackGeneration(supabase, listingId, kind);
  return {
    reason: decision.reason,
    freshlyConsumed: Boolean((consumed.data as { freshly_consumed?: boolean } | null)?.freshly_consumed),
  };
}

/** Generate an AI deal asset for a listing the caller owns, and persist it. */
export const generateDealAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { listingId: string; kind: AssetKind; extra?: string }) => {
    if (!input?.listingId) throw new Error("A listing is required.");
    if (!(input.kind in PROMPTS)) throw new Error("Unknown asset type.");
    return { listingId: input.listingId, kind: input.kind, extra: (input.extra ?? "").slice(0, 12000) };
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: listing, error } = await supabase
      .from("listings")
      .select(
        "id, title, industry, country, summary, description, price_cents, price_label, revenue_cents, ebitda_cents, employees, established_year, location_city, location_state",
      )
      .eq("id", data.listingId)
      .eq("owner_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!listing) throw new Error("Listing not found.");
    const packAccess = isDealPackAssetKind(data.kind)
      ? await assertDealPackAccess(supabase as unknown as AuthClient, userId, data.listingId, data.kind)
      : null;

    const content = await callAi(
      "You are a senior M&A analyst at a business brokerage. You write precise, buyer-ready deal material. Never invent specific figures that were not supplied — clearly label any estimate as an estimate. Output markdown only.",
      `${PROMPTS[data.kind]}\n\nBusiness details:\n${listingBrief(listing as ListingRow, data.extra)}`,
    );

    const { data: saved, error: saveErr } = await supabase
      .from("deal_assets")
      .insert({
        listing_id: data.listingId,
        owner_id: userId,
        kind: data.kind,
        title: TITLES[data.kind],
        content,
      })
      .select("id, kind, title, content, created_at")
      .single();
    if (saveErr) throw new Error(saveErr.message);
    const billing =
      packAccess?.reason === "free_credit" || packAccess?.reason === "paid_deal_pack"
        ? packAccess.reason
        : null;
    if (billing) {
      await import("@/lib/owner-alerts.server")
        .then((mod) =>
          mod.notifyDealPackGenerated({
            listingId: data.listingId,
            billing: billing === "free_credit" ? "free_credit" : "paid",
          }),
        )
        .catch((error: unknown) => {
          console.error("Owner Deal Pack alert failed.", {
            name: error instanceof Error ? error.name : "Error",
          });
        });
    }
    return { ...saved, dealPackReason: packAccess?.reason ?? null, freeCreditConsumed: packAccess?.freshlyConsumed ?? false };
  });

/** Score active buyer criteria against one of the caller's listings. */
export const findBuyers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { listingId: string }) => {
    if (!input?.listingId) throw new Error("A listing is required.");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("match_buyers_for_listing", {
      _listing_id: data.listingId,
    });
    if (error) throw new Error(error.message);
    return (rows ?? []).filter((r: { score: number }) => r.score >= 50);
  });

/** Record outreach to matched buyers and notify them in-app. */
export const launchOutreach = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { listingId: string; subject: string; body: string; criteriaIds: string[] }) => {
    if (!input?.listingId) throw new Error("A listing is required.");
    if (!input.subject?.trim() || !input.body?.trim()) throw new Error("Subject and message are required.");
    if (!input.criteriaIds?.length) throw new Error("Select at least one buyer.");
    return {
      listingId: input.listingId,
      subject: input.subject.slice(0, 200),
      body: input.body.slice(0, 8000),
      criteriaIds: input.criteriaIds.slice(0, 200),
    };
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: listing } = await supabase
      .from("listings")
      .select("id, title, slug")
      .eq("id", data.listingId)
      .eq("owner_id", userId)
      .maybeSingle();
    if (!listing) throw new Error("Listing not found.");

    const { data: matches, error: matchErr } = await supabase.rpc("match_buyers_for_listing", {
      _listing_id: data.listingId,
    });
    if (matchErr) throw new Error(matchErr.message);

    const chosen = (matches ?? []).filter((m: { criteria_id: string }) => data.criteriaIds.includes(m.criteria_id));
    if (!chosen.length) throw new Error("No matching buyers were selected.");

    const { error: insErr } = await supabase.from("deal_outreach").insert(
      chosen.map((m: { criteria_id: string; buyer_user_id: string; score: number }) => ({
        listing_id: data.listingId,
        owner_id: userId,
        buyer_criteria_id: m.criteria_id,
        buyer_user_id: m.buyer_user_id,
        match_score: m.score,
        subject: data.subject,
        body: data.body,
      })),
    );
    if (insErr) throw new Error(insErr.message);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("notifications").insert(
      chosen.map((m: { buyer_user_id: string }) => ({
        user_id: m.buyer_user_id,
        type: "deal_outreach",
        listing_id: data.listingId,
        title: data.subject,
        body: data.body.slice(0, 400),
        href: listing.slug ? `/listings/${listing.slug}` : "/listings",
      })),
    );

    return { sent: chosen.length };
  });
