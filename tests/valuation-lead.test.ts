import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { indicativeValuation } from "../src/lib/indicative-valuation";
import { PRIVATE_LISTING_TOTAL_CENTS, SINGLE_LISTING_CENTS } from "../src/lib/plans";
import { track } from "../src/lib/funnel-events";
import {
  acceptAiReasoning,
  clientIpFromHeaders,
  computeInstantValuation,
  countsForLimit,
  exceedsHourlyRateLimit,
  hashClientIp,
  honeypotTripped,
  industryMultipleBand,
  normalizeEmail,
  payloadTooLarge,
  submitInstantValuation,
  toPublicValuation,
  VALUATION_AI_MAX_OUTPUT_TOKENS,
  VALUATION_LIMITS,
  VALUATION_RATE_LIMIT,
  VALUATION_REASONING_INSTRUCTIONS,
  valuationBusinessSchema,
  valuationLeadSchema,
  valuationListingOffer,
  type ValuationDeps,
  type ValuationSaveInput,
} from "../src/lib/valuation-lead";

const base = {
  industry: "Retail",
  country: "Kenya",
  currency: "KES",
  revenue: 1_234_567,
  earnings: 234_567,
  earningsBasis: "sde" as const,
  yearsTrading: 3,
  independence: 0,
  growth: "stable" as const,
  customerConcentration: "balanced" as const,
  recurringRevenue: "some" as const,
};

const lead = {
  ...base,
  email: "Owner@Example.com",
  role: "owner" as const,
  consent: true as const,
  hpField: "",
};

function deps(overrides: Partial<ValuationDeps> = {}): ValuationDeps & {
  saves: ValuationSaveInput[];
  attempts: number;
  briefs: string[];
} {
  const saves: ValuationSaveInput[] = [];
  const briefs: string[] = [];
  const store = {
    saves,
    attempts: 0,
    briefs,
    now: Date.parse("2026-12-15T00:00:00Z"),
    ipHash: "a".repeat(64),
    recentCounts: async () => ({ ip: 0, email: 0 }),
    recordAttempt: async () => {
      store.attempts += 1;
    },
    save: async (input: ValuationSaveInput) => {
      saves.push(input);
      return { id: "11111111-1111-4111-8111-111111111111", deduped: saves.length > 1 };
    },
    writeReasoning: async (brief: string) => {
      briefs.push(brief);
      return null;
    },
    ...overrides,
  };
  return store;
}

describe("indicative valuation math", () => {
  test("keeps the published retail band when factors are neutral", () => {
    const stable = indicativeValuation({
      industry: "Retail",
      profit: 100000,
      years: 3,
      independence: 0,
      growth: "stable",
    });
    expect(stable?.low).toBe(160000);
    expect(stable?.high).toBe(260000);
    const instant = computeInstantValuation({
      ...base,
      currency: "AUD",
      country: "Australia",
      revenue: 400000,
      earnings: 100000,
      earningsBasis: "ebitda",
    });
    expect(instant?.valueLow).toBe(160000);
    expect(instant?.valueHigh).toBe(260000);
  });

  test("adjusts for concentration and recurring revenue without leaving the multiple method", () => {
    const high = indicativeValuation({
      industry: "Retail",
      profit: 100000,
      years: 3,
      independence: 0,
      growth: "stable",
      customerConcentration: "high",
    });
    expect(high?.multLow).toBeCloseTo(1.4, 5);
    expect(high?.low).toBeCloseTo(140000, 5);
    const recurring = indicativeValuation({
      industry: "Retail",
      profit: 100000,
      years: 3,
      independence: 0,
      growth: "stable",
      recurringRevenue: "most",
    });
    expect(recurring?.multLow).toBeCloseTo(1.75, 5);
  });

  test("uses the same multiples for every country and accepts large zero-decimal earnings", () => {
    const kenya = computeInstantValuation(base);
    const japan = computeInstantValuation({ ...base, country: "Japan", currency: "JPY" });
    expect(kenya?.multipleLow).toBe(japan?.multipleLow);
    expect(kenya?.valueLow).toBe(japan?.valueLow);
    const idr = indicativeValuation({
      industry: "Retail",
      profit: 5_000_000_000,
      years: 3,
      independence: 0,
      growth: "stable",
    });
    expect(idr?.low).toBe(8_000_000_000);
  });

  test("rejects an unknown industry and a non-positive profit", () => {
    expect(
      indicativeValuation({
        industry: "Not real",
        profit: 100000,
        years: 3,
        independence: 0,
        growth: "stable",
      }),
    ).toBeNull();
    expect(
      indicativeValuation({
        industry: "Retail",
        profit: 0,
        years: 3,
        independence: 0,
        growth: "stable",
      }),
    ).toBeNull();
  });
});

describe("valuation validation", () => {
  test("accepts any formatable currency and rejects a made-up code", () => {
    expect(valuationBusinessSchema.safeParse({ ...base, currency: "jpy" }).success).toBe(true);
    expect(valuationBusinessSchema.safeParse({ ...base, currency: "ZZZ" }).success).toBe(false);
    expect(
      valuationBusinessSchema.safeParse({ ...base, country: "Côte d'Ivoire", currency: "XOF" })
        .success,
    ).toBe(true);
  });

  test("requires consent, a role and an email before the lead schema passes", () => {
    expect(valuationLeadSchema.safeParse({ ...base }).success).toBe(false);
    expect(valuationLeadSchema.safeParse({ ...lead, consent: false }).success).toBe(false);
    expect(valuationLeadSchema.safeParse({ ...lead, role: "buyer" }).success).toBe(false);
    expect(valuationLeadSchema.safeParse(lead).success).toBe(true);
  });

  test("flags oversized payloads and the honeypot without treating them as a valuation", () => {
    expect(payloadTooLarge({ notes: "x".repeat(VALUATION_LIMITS.maxPayloadChars) })).toBe(true);
    expect(honeypotTripped({ hpField: "https://spam.example" })).toBe(true);
    expect(honeypotTripped({ hpField: 1 })).toBe(true);
    expect(honeypotTripped({ hpField: "   " })).toBe(false);
  });

  test("normalises email and reads a forwarded client IP", () => {
    expect(normalizeEmail("  Owner@Example.com ")).toBe("owner@example.com");
    const headers = new Headers({ "x-forwarded-for": "203.0.113.8, 10.0.0.1" });
    expect(clientIpFromHeaders(headers)).toBe("203.0.113.8");
    expect(clientIpFromHeaders(new Headers({ "cf-connecting-ip": "2001:db8::1" }))).toBe(
      "2001:db8::1",
    );
    expect(clientIpFromHeaders(new Headers())).toBeNull();
  });
});

describe("valuation api gate", () => {
  test("withholds the value range until email, role and consent are present", async () => {
    const store = deps();
    const closed = await submitInstantValuation({ ...base }, store);
    expect(closed.ok).toBe(false);
    if (!closed.ok) expect(closed.code).toBe("invalid");
    expect(JSON.stringify(closed)).not.toContain("234567");
    expect(store.saves).toHaveLength(0);
    expect(store.briefs).toHaveLength(0);
  });

  test("does not save or call the model when the honeypot is filled", async () => {
    const store = deps();
    const result = await submitInstantValuation({ ...lead, hpField: "filled" }, store);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("honeypot");
    expect(store.saves).toHaveLength(0);
    expect(store.attempts).toBe(0);
    expect(store.briefs).toHaveLength(0);
  });

  test("rate limits the fifth prior attempt per IP and per email", async () => {
    expect(exceedsHourlyRateLimit({ ip: VALUATION_RATE_LIMIT, email: 0 })).toBe(true);
    expect(exceedsHourlyRateLimit({ ip: 0, email: VALUATION_RATE_LIMIT })).toBe(true);
    expect(
      exceedsHourlyRateLimit({ ip: VALUATION_RATE_LIMIT - 1, email: VALUATION_RATE_LIMIT - 1 }),
    ).toBe(false);
    expect(countsForLimit(null, 99, 1)).toEqual({ ip: 0, email: 1 });

    const blocked = deps({ recentCounts: async () => ({ ip: 5, email: 1 }) });
    const result = await submitInstantValuation(lead, blocked);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("rate_limit");
    expect(blocked.saves).toHaveLength(0);
    expect(blocked.briefs).toHaveLength(0);
    expect(blocked.attempts).toBe(1);

    const open = deps({ ipHash: null, recentCounts: async () => countsForLimit(null, 99, 1) });
    const allowed = await submitInstantValuation(lead, open);
    expect(allowed.ok).toBe(true);
  });

  test("returns a public range, dedupes on the normalised email, and drops private inputs", async () => {
    const store = deps();
    const first = await submitInstantValuation(lead, store);
    const second = await submitInstantValuation({ ...lead, email: " owner@example.com " }, store);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(store.saves.map((item) => item.emailNormalized)).toEqual([
      "owner@example.com",
      "owner@example.com",
    ]);
    if (!first.ok) return;
    expect(first.result.valueLow).toBeCloseTo(234567 * first.result.multipleLow, 5);
    expect(first.sharePath).toBe("/valuation/r/11111111-1111-4111-8111-111111111111");
    const serialised = JSON.stringify(first.result);
    expect(serialised).not.toContain("owner@example.com");
    expect(serialised).not.toContain("1234567");
    expect(serialised).not.toContain("234567");
    expect(serialised).not.toContain("Kenya");
    expect(first.result).not.toHaveProperty("email");
    expect(first.result).not.toHaveProperty("revenue");
    expect(store.briefs[0]).not.toContain("234567");
    expect(store.briefs).toHaveLength(2);
  });

  test("keeps the calculated explanation when the model repeats private figures", async () => {
    const store = deps({
      writeReasoning: async () =>
        `The earnings of 234567 support this indicative range. This is not a formal valuation or financial advice. `.repeat(
          2,
        ),
    });
    const result = await submitInstantValuation(lead, store);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.result.reasoning).not.toContain("234567");
    expect(result.result.reasoning).toContain("not a formal valuation");
    const safe = acceptAiReasoning(
      "This indicative range uses the calculated earnings multiple for a main-street business. It is not a formal valuation or financial advice, and it does not promise a sale.",
      { email: "owner@example.com", revenue: base.revenue, earnings: base.earnings },
    );
    expect(safe).toContain("indicative");
  });
});

describe("valuation boundaries", () => {
  test("the teaser is only the published multiple band", () => {
    expect(industryMultipleBand("Retail")).toEqual({
      multipleLow: 1.6,
      multipleHigh: 2.6,
      notice: expect.any(String),
    });
    expect(JSON.stringify(industryMultipleBand("Retail"))).not.toContain("160000");
  });

  test("the public projection cannot carry the lead email or the inputs", () => {
    const pub = toPublicValuation({
      id: "11111111-1111-4111-8111-111111111111",
      industry: "Retail",
      currency: "KES",
      earningsBasis: "sde",
      multipleLow: 1.6,
      multipleHigh: 2.6,
      valueLow: 100,
      valueHigh: 200,
      reasoning: "Indicative only.",
      notice: "This range is indicative.",
      email: "secret@example.com",
      revenue: 999999,
      earnings: 888888,
      country: "Kenya",
      yearsTrading: 8,
      role: "owner",
    });
    expect(JSON.stringify(pub)).not.toContain("secret@example.com");
    expect(JSON.stringify(pub)).not.toContain("999999");
    expect(pub).not.toHaveProperty("country");
  });

  test("the private listing price is read from the catalogue", () => {
    expect(valuationListingOffer("Australia").includingTaxMinor).toBe(PRIVATE_LISTING_TOTAL_CENTS);
    expect(valuationListingOffer("Kenya").includingTaxMinor).toBe(SINGLE_LISTING_CENTS);
    expect(valuationListingOffer("Australia").code).toBe("private_listing_180d");
    const ui = readFileSync(
      new URL("../src/components/site/ValuationOutcome.tsx", import.meta.url),
      "utf8",
    );
    expect(ui).not.toMatch(/A\$249|24900|22636/);
    expect(ui).toContain("valuationListingOffer");
  });

  test("AI instructions keep the model from inventing the valuation", () => {
    expect(VALUATION_REASONING_INSTRUCTIONS).toContain("already been calculated");
    expect(VALUATION_REASONING_INSTRUCTIONS).toContain("Never invent specific figures");
    expect(VALUATION_REASONING_INSTRUCTIONS).toContain("not a formal valuation");
    expect(VALUATION_AI_MAX_OUTPUT_TOKENS).toBeLessThanOrEqual(180);
    const server = readFileSync(
      new URL("../src/lib/valuation-reasoning.server.ts", import.meta.url),
      "utf8",
    );
    expect(server).toContain("maxRetries: 0");
    expect(server).toContain("LOVABLE_API_KEY");
    expect(server).not.toMatch(/sk-|Bearer [A-Za-z0-9]/);
    const page = readFileSync(new URL("../src/routes/valuation.tsx", import.meta.url), "utf8");
    expect(page).not.toContain("LOVABLE_API_KEY");
    expect(page).not.toContain("supabaseAdmin");
  });

  test("RLS lets the service role write and only admins read", () => {
    const sql = readFileSync(
      new URL("../supabase/migrations/20261215114000_instant_valuation_leads.sql", import.meta.url),
      "utf8",
    );
    for (const table of ["valuation_leads", "valuation_results", "valuation_rate_events"]) {
      expect(sql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`);
      expect(sql).toContain(`ALTER TABLE public.${table} FORCE ROW LEVEL SECURITY`);
    }
    expect(sql).toContain(
      "REVOKE ALL ON public.valuation_leads, public.valuation_results, public.valuation_rate_events FROM PUBLIC, anon, authenticated",
    );
    expect(sql).toContain(
      "GRANT ALL ON public.valuation_leads, public.valuation_results, public.valuation_rate_events TO service_role",
    );
    expect(sql).toContain(
      "GRANT SELECT ON public.valuation_leads, public.valuation_results TO authenticated",
    );
    expect(sql).not.toContain("GRANT SELECT ON public.valuation_rate_events");
    expect(sql).toMatch(
      /CREATE POLICY valuation_leads_admin_read[\s\S]*FOR SELECT[\s\S]*TO authenticated[\s\S]*has_role\(auth\.uid\(\), 'admin'\)/,
    );
    expect(sql).toMatch(
      /CREATE POLICY valuation_results_admin_read[\s\S]*has_role\(auth\.uid\(\), 'admin'\)/,
    );
    expect(sql).not.toMatch(/FOR INSERT|FOR UPDATE|FOR DELETE|TO anon/);
    expect(sql).toContain("UNIQUE (email_normalized)");
  });

  test("the sitemap lists the tool and share links stay noindex", () => {
    const sitemap = readFileSync(
      new URL("../src/routes/sitemap[.]xml.tsx", import.meta.url),
      "utf8",
    );
    expect(sitemap).toContain('path: "/valuation"');
    expect(sitemap).not.toMatch(/path:\s*"\/valuation\/r/);
    const robots = readFileSync(new URL("../public/robots.txt", import.meta.url), "utf8");
    expect(robots).toContain("Disallow: /valuation/r/");
    const share = readFileSync(
      new URL("../src/routes/valuation.r.$id.tsx", import.meta.url),
      "utf8",
    );
    expect(share).toContain('content: "noindex,nofollow"');
    const header = readFileSync(
      new URL("../src/components/site/SiteHeader.tsx", import.meta.url),
      "utf8",
    );
    expect(header).toContain("'Valuation'");
    const home = readFileSync(
      new URL("../src/components/site/BrokerAcquisitionPage.tsx", import.meta.url),
      "utf8",
    );
    expect(home).toContain('to="/valuation"');
  });

  test("the funnel helper records the valuation events without throwing", () => {
    expect(() => track("valuation_started", { industry: "Retail" })).not.toThrow();
    expect(() => track("lead_captured", { role: "broker" })).not.toThrow();
    expect(() => track("valuation_completed", { currency: "KES" })).not.toThrow();
  });

  test("hashes a client IP so the raw address is not the stored key", async () => {
    const hashed = await hashClientIp("203.0.113.8", "salt");
    expect(hashed).toHaveLength(64);
    expect(hashed).not.toContain("203.0.113.8");
    expect(await hashClientIp("203.0.113.8", "salt")).toBe(hashed);
    expect(await hashClientIp("203.0.113.8", "other")).not.toBe(hashed);
  });
});
