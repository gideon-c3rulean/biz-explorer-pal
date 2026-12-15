import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  clientIpFromHeaders,
  countsForLimit,
  hashClientIp,
  submitInstantValuation,
  toPublicValuation,
  VALUATION_LIMITS,
  type PublicValuation,
  type ValuationDeps,
  type ValuationSaveInput,
} from "@/lib/valuation-lead";

type Row = Record<string, unknown>;

type AdminDb = {
  from(table: string): {
    select(columns: string, options?: { count?: "exact"; head?: boolean }): Filter;
    insert(row: Record<string, unknown>): Filter;
    update(row: Record<string, unknown>): Filter;
  };
};

type Filter = {
  select(columns: string): Filter;
  eq(column: string, value: string): Filter;
  gte(column: string, value: string): Filter;
  maybeSingle(): Promise<{ data: Row | null; error: { message: string } | null }>;
  single(): Promise<{ data: Row | null; error: { message: string } | null }>;
  then: Promise<{
    data: Row | null;
    error: { message: string } | null;
    count: number | null;
  }>["then"];
};

const UNAVAILABLE = "This indicative range is not available right now.";

async function adminDb(): Promise<AdminDb> {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error("Valuation storage is not configured");
    throw new Error(UNAVAILABLE);
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as AdminDb;
}

async function countSince(db: AdminDb, column: string, value: string, sinceIso: string) {
  const { count, error } = await db
    .from("valuation_rate_events")
    .select("id", { count: "exact", head: true })
    .eq(column, value)
    .gte("created_at", sinceIso);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

function numberField(row: Row, key: string) {
  const value = Number(row[key]);
  if (!Number.isFinite(value)) throw new Error("Stored valuation was incomplete.");
  return value;
}

async function saveValuation(db: AdminDb, input: ValuationSaveInput) {
  const now = new Date().toISOString();
  const { data: existing, error: lookupError } = await db
    .from("valuation_leads")
    .select("id")
    .eq("email_normalized", input.emailNormalized)
    .maybeSingle();
  if (lookupError) throw new Error(lookupError.message);

  let leadId = typeof existing?.id === "string" ? existing.id : null;
  let deduped = Boolean(leadId);
  if (leadId) {
    const { error } = await db
      .from("valuation_leads")
      .update({ email: input.email, role: input.role, consent_at: now, updated_at: now })
      .eq("id", leadId);
    if (error) throw new Error(error.message);
  } else {
    const { data, error } = await db
      .from("valuation_leads")
      .insert({ email: input.email, email_normalized: input.emailNormalized, role: input.role })
      .select("id")
      .single();
    if (error && /duplicate key/i.test(error.message)) {
      const { data: raced, error: racedError } = await db
        .from("valuation_leads")
        .select("id")
        .eq("email_normalized", input.emailNormalized)
        .maybeSingle();
      if (racedError || !raced || typeof raced.id !== "string") throw new Error(error.message);
      leadId = raced.id;
      deduped = true;
      const { error: updateError } = await db
        .from("valuation_leads")
        .update({ email: input.email, role: input.role, consent_at: now, updated_at: now })
        .eq("id", leadId);
      if (updateError) throw new Error(updateError.message);
    } else if (error || !data || typeof data.id !== "string") {
      throw new Error(error?.message ?? "Lead was not saved.");
    } else {
      leadId = data.id;
    }
  }

  const { data: result, error: resultError } = await db
    .from("valuation_results")
    .insert({
      lead_id: leadId,
      industry: input.industry,
      country: input.country,
      currency: input.currency,
      revenue: input.revenue,
      earnings: input.earnings,
      earnings_basis: input.earningsBasis,
      years_trading: input.yearsTrading,
      factors: input.factors,
      multiple_low: input.multipleLow,
      multiple_high: input.multipleHigh,
      value_low: input.valueLow,
      value_high: input.valueHigh,
      reasoning: input.reasoning,
    })
    .select("id")
    .single();
  if (resultError || !result || typeof result.id !== "string") {
    throw new Error(resultError?.message ?? "Valuation was not saved.");
  }
  return { id: result.id, deduped };
}

async function valuationDeps(): Promise<ValuationDeps> {
  const db = await adminDb();
  const { getRequest } = await import("@tanstack/react-start/server");
  const request = getRequest();
  const ip = clientIpFromHeaders(request.headers);
  const salt = process.env.VALUATION_IP_SALT || "utopia-valuation-ip";
  const ipHash = ip ? await hashClientIp(ip, salt) : null;
  return {
    now: Date.now(),
    ipHash,
    recentCounts: async ({ ipHash: hashedIp, emailNormalized, sinceMs }) => {
      const since = new Date(sinceMs).toISOString();
      const email = await countSince(db, "email_normalized", emailNormalized, since);
      const ipCount = hashedIp ? await countSince(db, "ip_hash", hashedIp, since) : 0;
      return countsForLimit(hashedIp, ipCount, email);
    },
    recordAttempt: async ({ ipHash: hashedIp, emailNormalized }) => {
      const { error } = await db.from("valuation_rate_events").insert({
        ip_hash: hashedIp ?? `missing:${crypto.randomUUID()}`,
        email_normalized: emailNormalized,
      });
      if (error) throw new Error(error.message);
    },
    save: (input) => saveValuation(db, input),
    writeReasoning: async (brief) => {
      const { rewriteValuationReasoning } = await import("@/lib/valuation-reasoning.server");
      return rewriteValuationReasoning(brief);
    },
  };
}

export const submitValuationLead = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    try {
      if (JSON.stringify(input ?? null).length > VALUATION_LIMITS.maxPayloadChars) {
        throw new Error("This request is too large.");
      }
    } catch (error) {
      if (error instanceof Error && error.message === "This request is too large.") throw error;
      throw new Error("This request is too large.");
    }
    return input;
  })
  .handler(async ({ data }) => {
    try {
      return await submitInstantValuation(data, await valuationDeps());
    } catch (error) {
      console.error("Valuation submit failed", error instanceof Error ? error.name : "error");
      return { ok: false as const, code: "unavailable" as const, error: UNAVAILABLE };
    }
  });

export const getSharedValuation = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }): Promise<PublicValuation | null> => {
    const db = await adminDb();
    const { data: row, error } = await db
      .from("valuation_results")
      .select(
        "id, industry, currency, earnings_basis, multiple_low, multiple_high, value_low, value_high, reasoning",
      )
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(UNAVAILABLE);
    if (!row || typeof row.id !== "string") return null;
    const basis =
      row.earnings_basis === "sde" ? "sde" : row.earnings_basis === "ebitda" ? "ebitda" : null;
    if (
      !basis ||
      typeof row.industry !== "string" ||
      typeof row.currency !== "string" ||
      typeof row.reasoning !== "string"
    ) {
      return null;
    }
    return toPublicValuation({
      id: row.id,
      industry: row.industry,
      currency: row.currency,
      earningsBasis: basis,
      multipleLow: numberField(row, "multiple_low"),
      multipleHigh: numberField(row, "multiple_high"),
      valueLow: numberField(row, "value_low"),
      valueHigh: numberField(row, "value_high"),
      reasoning: row.reasoning,
      notice: "",
    });
  });
