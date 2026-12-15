import { z } from "zod";
import { ENABLED_COUNTRIES } from "./geo";
import {
  INDICATIVE_MULTIPLES,
  INDICATIVE_VALUATION_NOTICE,
  indicativeValuation,
  type CustomerConcentration,
  type RecurringRevenue,
  type ValuationGrowth,
} from "./indicative-valuation";
import { INDUSTRIES } from "./plans";
import { formatPayable, offerPriceInCountry, PRIVATE_SELLER_OFFER } from "./commerce-catalogue";

export const VALUATION_RATE_LIMIT = 5;
export const VALUATION_RATE_WINDOW_MS = 60 * 60 * 1000;
export const VALUATION_AI_MAX_OUTPUT_TOKENS = 180;
export const VALUATION_AI_TIMEOUT_MS = 8_000;

export const VALUATION_LIMITS = {
  maxMoney: 1e15,
  maxPayloadChars: 4_000,
  maxReasoningChars: 900,
} as const;

/** Instructions for the gateway call. Numbers are already calculated; the model only writes the explanation. */
export const VALUATION_REASONING_INSTRUCTIONS = [
  "You are a senior M&A analyst writing a short public explanation of an indicative small-business valuation that has already been calculated.",
  "Never invent specific figures that were not supplied — clearly label any estimate as an estimate.",
  "Describe the indicative valuation range with the multiple used and its reasoning.",
  "Do not change the multiple. Do not invent comparables, statistics, testimonials, buyer demand or local market prices.",
  "Do not state revenue or the exact earnings amount. Refer to the earnings measure and the multiple only.",
  "Write one paragraph of at most 500 characters.",
  "Say that the range is indicative and is not a formal valuation or financial advice.",
].join(" ");

const EXTRA_MARKETS: { name: string; currency: string }[] = [
  { name: "India", currency: "INR" },
  { name: "Japan", currency: "JPY" },
  { name: "China", currency: "CNY" },
  { name: "Hong Kong", currency: "HKD" },
  { name: "South Korea", currency: "KRW" },
  { name: "Taiwan", currency: "TWD" },
  { name: "Malaysia", currency: "MYR" },
  { name: "Thailand", currency: "THB" },
  { name: "Vietnam", currency: "VND" },
  { name: "Philippines", currency: "PHP" },
  { name: "Pakistan", currency: "PKR" },
  { name: "Bangladesh", currency: "BDT" },
  { name: "United Arab Emirates", currency: "AED" },
  { name: "Saudi Arabia", currency: "SAR" },
  { name: "Qatar", currency: "QAR" },
  { name: "Israel", currency: "ILS" },
  { name: "Turkey", currency: "TRY" },
  { name: "Nigeria", currency: "NGN" },
  { name: "Kenya", currency: "KES" },
  { name: "Ghana", currency: "GHS" },
  { name: "Egypt", currency: "EGP" },
  { name: "Morocco", currency: "MAD" },
  { name: "Brazil", currency: "BRL" },
  { name: "Mexico", currency: "MXN" },
  { name: "Argentina", currency: "ARS" },
  { name: "Chile", currency: "CLP" },
  { name: "Colombia", currency: "COP" },
  { name: "Switzerland", currency: "CHF" },
  { name: "Sweden", currency: "SEK" },
  { name: "Norway", currency: "NOK" },
  { name: "Denmark", currency: "DKK" },
  { name: "Poland", currency: "PLN" },
  { name: "Czech Republic", currency: "CZK" },
  { name: "Hungary", currency: "HUF" },
  { name: "Romania", currency: "RON" },
  { name: "France", currency: "EUR" },
  { name: "Germany", currency: "EUR" },
  { name: "Spain", currency: "EUR" },
  { name: "Italy", currency: "EUR" },
  { name: "Netherlands", currency: "EUR" },
  { name: "Belgium", currency: "EUR" },
  { name: "Portugal", currency: "EUR" },
  { name: "Austria", currency: "EUR" },
  { name: "Finland", currency: "EUR" },
  { name: "Greece", currency: "EUR" },
];

export const VALUATION_MARKETS: { name: string; currency: string }[] = [
  ...ENABLED_COUNTRIES.map((country) => ({ name: country.name, currency: country.currency })),
  ...EXTRA_MARKETS,
];

const supportedCurrencies = new Set(
  typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("currency") : [],
);

export function isFormatableCurrency(code: string) {
  if (!/^[A-Z]{3}$/.test(code)) return false;
  if (supportedCurrencies.size > 0) return supportedCurrencies.has(code);
  try {
    new Intl.NumberFormat("en", { style: "currency", currency: code }).format(0);
    return true;
  } catch {
    return false;
  }
}

export const VALUATION_CURRENCIES = [
  ...new Set([...VALUATION_MARKETS.map((market) => market.currency), "USD", "EUR", "GBP"]),
]
  .filter((code) => isFormatableCurrency(code))
  .sort();

export function formatValuationMoney(amount: number, currency: string) {
  const rounded = Math.round(amount);
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(rounded);
  } catch {
    return `${currency} ${rounded.toLocaleString("en")}`;
  }
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function clientIpFromHeaders(headers: { get(name: string): string | null }) {
  const candidates = [
    headers.get("cf-connecting-ip"),
    headers.get("x-real-ip"),
    headers.get("x-forwarded-for"),
  ];
  for (const candidate of candidates) {
    const token = candidate?.split(",")[0]?.trim().replace(/^"|"$/g, "").slice(0, 64) ?? "";
    if (/^[0-9a-fA-F:.]+$/.test(token)) return token;
  }
  return null;
}

export async function hashClientIp(ip: string, salt: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}\n${ip}`));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const countryName = z
  .string()
  .trim()
  .min(2, "Enter a country.")
  .max(80, "Country is too long.")
  .regex(/^[\p{L}][\p{L} .'-]*$/u, "Enter a country name.");

export const valuationBusinessSchema = z
  .object({
    industry: z.string().refine((value) => INDUSTRIES.includes(value), "Choose an industry."),
    country: countryName,
    currency: z
      .string()
      .trim()
      .transform((value) => value.toUpperCase())
      .refine((value) => /^[A-Z]{3}$/.test(value), "Enter a 3-letter currency code."),
    revenue: z
      .number({ invalid_type_error: "Enter annual revenue." })
      .positive("Enter annual revenue.")
      .max(VALUATION_LIMITS.maxMoney, "Revenue is too large."),
    earnings: z
      .number({ invalid_type_error: "Enter annual earnings." })
      .positive("Enter annual earnings.")
      .max(VALUATION_LIMITS.maxMoney, "Earnings are too large."),
    earningsBasis: z.enum(["ebitda", "sde"]),
    yearsTrading: z.number().min(0, "Years trading cannot be negative.").max(100),
    independence: z.number().min(0).max(100),
    growth: z.enum(["declining", "stable", "growing"]),
    customerConcentration: z.enum(["low", "balanced", "high"]),
    recurringRevenue: z.enum(["none", "some", "most"]),
  })
  .superRefine((value, ctx) => {
    if (!isFormatableCurrency(value.currency)) {
      ctx.addIssue({ code: "custom", path: ["currency"], message: "Enter a valid currency code." });
    }
    if (value.earnings > value.revenue * 5) {
      ctx.addIssue({
        code: "custom",
        path: ["earnings"],
        message: "Earnings are far above revenue. Check both figures.",
      });
    }
  });

export const valuationLeadSchema = valuationBusinessSchema.and(
  z.object({
    email: z
      .string()
      .trim()
      .email("Enter a valid email address.")
      .max(255)
      .transform((value) => value.toLowerCase()),
    role: z.enum(["broker", "owner"], {
      errorMap: () => ({ message: "Choose whether you are a broker or an owner." }),
    }),
    consent: z.literal(true, { errorMap: () => ({ message: "Consent is required." }) }),
    hpField: z.string().max(200).optional(),
  }),
);

export type ValuationBusiness = z.infer<typeof valuationBusinessSchema>;
export type ValuationLeadInput = z.infer<typeof valuationLeadSchema>;

export type PublicValuation = {
  id: string;
  industry: string;
  currency: string;
  earningsBasis: "ebitda" | "sde";
  multipleLow: number;
  multipleHigh: number;
  valueLow: number;
  valueHigh: number;
  reasoning: string;
  notice: string;
};

export type ValuationRecord = PublicValuation & {
  email?: string;
  country?: string;
  revenue?: number;
  earnings?: number;
  yearsTrading?: number;
  role?: "broker" | "owner";
  factors?: unknown;
};

export function toPublicValuation(row: ValuationRecord): PublicValuation {
  return {
    id: row.id,
    industry: row.industry,
    currency: row.currency,
    earningsBasis: row.earningsBasis,
    multipleLow: row.multipleLow,
    multipleHigh: row.multipleHigh,
    valueLow: row.valueLow,
    valueHigh: row.valueHigh,
    reasoning: row.reasoning,
    notice: row.notice || INDICATIVE_VALUATION_NOTICE,
  };
}

export function valuationSharePath(id: string) {
  return `/valuation/r/${id}`;
}

/** Unadjusted published industry band. The factor-adjusted range stays behind the lead gate. */
export function industryMultipleBand(industry: string) {
  if (!INDUSTRIES.includes(industry)) return null;
  const band = INDICATIVE_MULTIPLES[industry];
  if (!band) return null;
  return { multipleLow: band[0], multipleHigh: band[1], notice: INDICATIVE_VALUATION_NOTICE };
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

export function buildIndicativeReasoning(
  input: Pick<
    ValuationBusiness,
    | "industry"
    | "currency"
    | "earningsBasis"
    | "yearsTrading"
    | "independence"
    | "growth"
    | "customerConcentration"
    | "recurringRevenue"
    | "revenue"
    | "earnings"
  >,
  range: { multLow: number; multHigh: number },
) {
  const basis = input.earningsBasis === "sde" ? "seller's discretionary earnings" : "EBITDA";
  const years =
    input.yearsTrading >= 10
      ? "a long trading history"
      : input.yearsTrading >= 5
        ? "several years of trading"
        : "a short trading history";
  const owner =
    input.independence >= 70
      ? "limited day-to-day reliance on the owner"
      : input.independence <= 30
        ? "heavy reliance on the owner"
        : "partial reliance on the owner";
  const growth =
    input.growth === "growing"
      ? "recent growth"
      : input.growth === "declining"
        ? "a declining recent trend"
        : "broadly stable recent trading";
  const customers =
    input.customerConcentration === "high"
      ? "high customer concentration"
      : input.customerConcentration === "low"
        ? "a spread of customers"
        : "moderate customer concentration";
  const recurring =
    input.recurringRevenue === "most"
      ? "mostly recurring revenue"
      : input.recurringRevenue === "none"
        ? "little recurring revenue"
        : "some recurring revenue";
  const marginNote =
    input.earnings > input.revenue
      ? " Earnings are higher than revenue, so those two inputs should be checked before anyone relies on the range."
      : "";
  return `This indicative range applies ${range.multLow.toFixed(1)}× to ${range.multHigh.toFixed(1)}× to the ${basis} supplied. It uses illustrative small-business earnings multiples for ${input.industry}, then adjusts for ${years}, ${owner}, ${growth}, ${customers} and ${recurring}. The same multiples are used for every country. Amounts stay in ${input.currency} as entered and are not a converted price.${marginNote} ${INDICATIVE_VALUATION_NOTICE}`;
}

export function computeInstantValuation(input: ValuationBusiness) {
  const range = indicativeValuation({
    industry: input.industry,
    profit: input.earnings,
    years: input.yearsTrading,
    independence: input.independence,
    growth: input.growth as ValuationGrowth,
    customerConcentration: input.customerConcentration as CustomerConcentration,
    recurringRevenue: input.recurringRevenue as RecurringRevenue,
  });
  if (!range) return null;
  const multipleLow = round2(range.multLow);
  const multipleHigh = round2(range.multHigh);
  const valued = {
    multipleLow,
    multipleHigh,
    valueLow: input.earnings * multipleLow,
    valueHigh: input.earnings * multipleHigh,
  };
  return {
    ...valued,
    reasoning: buildIndicativeReasoning(input, { multLow: multipleLow, multHigh: multipleHigh }),
  };
}

export function valuationReasoningBrief(
  input: ValuationBusiness,
  range: { multipleLow: number; multipleHigh: number },
) {
  const basis = input.earningsBasis === "sde" ? "seller's discretionary earnings" : "EBITDA";
  return [
    `Industry: ${input.industry}`,
    `Currency: ${input.currency}`,
    `Earnings measure: ${basis}`,
    `Years trading band: ${input.yearsTrading >= 10 ? "10 or more" : input.yearsTrading >= 5 ? "5 to 9" : "under 5"}`,
    `Growth: ${input.growth}`,
    `Owner independence score band: ${input.independence >= 70 ? "high" : input.independence <= 30 ? "low" : "mixed"}`,
    `Customer concentration: ${input.customerConcentration}`,
    `Recurring revenue: ${input.recurringRevenue}`,
    `Calculated earnings multiple: ${range.multipleLow.toFixed(2)} to ${range.multipleHigh.toFixed(2)}`,
    "Revenue and the exact earnings amount are withheld. Do not guess them.",
  ].join("\n");
}

export function acceptAiReasoning(
  text: string,
  secrets: { email: string; revenue: number; earnings: number },
) {
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (trimmed.length < 80 || trimmed.length > 500) return null;
  if (!/indicative/i.test(trimmed)) return null;
  if (!/not a formal valuation/i.test(trimmed)) return null;
  if (trimmed.toLowerCase().includes(secrets.email.toLowerCase())) return null;
  for (const amount of [secrets.revenue, secrets.earnings]) {
    const digits = String(Math.round(amount));
    if (digits.length >= 4 && trimmed.includes(digits)) return null;
  }
  return trimmed;
}

export type AttemptCounts = { ip: number; email: number };

export function exceedsHourlyRateLimit(counts: AttemptCounts, limit = VALUATION_RATE_LIMIT) {
  return counts.ip >= limit || counts.email >= limit;
}

/** A missing client IP must not collapse every visitor into one shared bucket. */
export function countsForLimit(
  ipHash: string | null,
  ipCount: number,
  emailCount: number,
): AttemptCounts {
  return { ip: ipHash ? ipCount : 0, email: emailCount };
}

export function payloadTooLarge(raw: unknown) {
  try {
    return JSON.stringify(raw).length > VALUATION_LIMITS.maxPayloadChars;
  } catch {
    return true;
  }
}

export function honeypotTripped(raw: unknown) {
  if (!raw || typeof raw !== "object") return false;
  const value = (raw as { hpField?: unknown }).hpField;
  if (typeof value === "string") return value.trim().length > 0;
  return value != null && value !== false;
}

export function billingCodeForValuationCountry(country: string) {
  const normalized = country.trim().toLowerCase();
  if (normalized === "australia" || normalized === "au") return "AU";
  return "XX";
}

export function valuationListingOffer(country: string) {
  const price = offerPriceInCountry(PRIVATE_SELLER_OFFER, billingCodeForValuationCountry(country));
  return {
    code: PRIVATE_SELLER_OFFER.code,
    name: PRIVATE_SELLER_OFFER.name,
    days: PRIVATE_SELLER_OFFER.publicationDays,
    amountLabel: formatPayable(price.includingTax),
    taxNote: price.tax.rate > 0 ? `including ${price.tax.label}` : "AUD, no Australian GST",
    includingTaxMinor: price.includingTax,
  };
}

export type ValuationSaveInput = {
  email: string;
  emailNormalized: string;
  role: "broker" | "owner";
  country: string;
  currency: string;
  industry: string;
  revenue: number;
  earnings: number;
  earningsBasis: "ebitda" | "sde";
  yearsTrading: number;
  factors: {
    independence: number;
    growth: ValuationGrowth;
    customerConcentration: CustomerConcentration;
    recurringRevenue: RecurringRevenue;
  };
  multipleLow: number;
  multipleHigh: number;
  valueLow: number;
  valueHigh: number;
  reasoning: string;
};

export type ValuationDeps = {
  now: number;
  ipHash: string | null;
  recentCounts: (args: {
    ipHash: string | null;
    emailNormalized: string;
    sinceMs: number;
  }) => Promise<AttemptCounts>;
  recordAttempt: (args: {
    ipHash: string | null;
    emailNormalized: string;
    at: number;
  }) => Promise<void>;
  save: (input: ValuationSaveInput) => Promise<{ id: string; deduped: boolean }>;
  writeReasoning?: (brief: string) => Promise<string | null>;
};

export type ValuationSubmitResult =
  | { ok: true; result: PublicValuation; sharePath: string; deduped: boolean }
  | { ok: false; code: "invalid" | "honeypot" | "rate_limit" | "unavailable"; error: string };

const GENERIC_REJECT = "We couldn't process that request.";

export async function submitInstantValuation(
  raw: unknown,
  deps: ValuationDeps,
): Promise<ValuationSubmitResult> {
  if (payloadTooLarge(raw)) {
    return { ok: false, code: "invalid", error: "This request is too large." };
  }
  if (honeypotTripped(raw)) {
    return { ok: false, code: "honeypot", error: GENERIC_REJECT };
  }
  const parsed = valuationLeadSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      code: "invalid",
      error: parsed.error.issues[0]?.message ?? "Check the business details and try again.",
    };
  }
  const input = parsed.data;
  const emailNormalized = normalizeEmail(input.email);
  const sinceMs = deps.now - VALUATION_RATE_WINDOW_MS;
  const counts = await deps.recentCounts({ ipHash: deps.ipHash, emailNormalized, sinceMs });
  if (exceedsHourlyRateLimit(counts)) {
    await deps.recordAttempt({ ipHash: deps.ipHash, emailNormalized, at: deps.now });
    return {
      ok: false,
      code: "rate_limit",
      error:
        "Too many indicative valuations for this email or network. Please try again in about an hour.",
    };
  }
  await deps.recordAttempt({ ipHash: deps.ipHash, emailNormalized, at: deps.now });

  const computed = computeInstantValuation(input);
  if (!computed || computed.reasoning.length > VALUATION_LIMITS.maxReasoningChars) {
    return {
      ok: false,
      code: "invalid",
      error: "Those figures could not be valued. Check them and try again.",
    };
  }

  let reasoning = computed.reasoning;
  if (deps.writeReasoning) {
    try {
      const draft = await deps.writeReasoning(valuationReasoningBrief(input, computed));
      const accepted = draft
        ? acceptAiReasoning(draft, {
            email: emailNormalized,
            revenue: input.revenue,
            earnings: input.earnings,
          })
        : null;
      if (accepted) reasoning = accepted;
    } catch (error) {
      console.error("Valuation reasoning skipped", error instanceof Error ? error.name : "error");
    }
  }

  try {
    const saved = await deps.save({
      email: input.email,
      emailNormalized,
      role: input.role,
      country: input.country,
      currency: input.currency,
      industry: input.industry,
      revenue: input.revenue,
      earnings: input.earnings,
      earningsBasis: input.earningsBasis,
      yearsTrading: input.yearsTrading,
      factors: {
        independence: input.independence,
        growth: input.growth,
        customerConcentration: input.customerConcentration,
        recurringRevenue: input.recurringRevenue,
      },
      multipleLow: computed.multipleLow,
      multipleHigh: computed.multipleHigh,
      valueLow: computed.valueLow,
      valueHigh: computed.valueHigh,
      reasoning,
    });
    const result = toPublicValuation({
      id: saved.id,
      industry: input.industry,
      currency: input.currency,
      earningsBasis: input.earningsBasis,
      multipleLow: computed.multipleLow,
      multipleHigh: computed.multipleHigh,
      valueLow: computed.valueLow,
      valueHigh: computed.valueHigh,
      reasoning,
      notice: INDICATIVE_VALUATION_NOTICE,
      email: emailNormalized,
      revenue: input.revenue,
      earnings: input.earnings,
      country: input.country,
      yearsTrading: input.yearsTrading,
      role: input.role,
    });
    return { ok: true, result, sharePath: valuationSharePath(saved.id), deduped: saved.deduped };
  } catch (error) {
    console.error("Valuation lead save failed", error instanceof Error ? error.name : "error");
    return {
      ok: false,
      code: "unavailable",
      error: "This indicative range could not be saved. Please try again.",
    };
  }
}
