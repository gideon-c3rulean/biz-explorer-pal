import { formatMoney } from "./plans";

// Country registry — the single source of truth for the markets the backend
// supports: currency, how amounts are stored/formatted, and first-level
// regions (states/provinces). Adding a market is one entry here; creation,
// search, currency display and region pickers all read from it.
//
// `enabled` = selectable when listing/searching a business (data layer).
// SEO locale routing (hreflang) is a separate concern in src/lib/i18n.ts.

export type Country = {
  code: string; // ISO 3166-1 alpha-2
  name: string;
  currency: string; // ISO 4217
  currencyLocale: string;
  /** Minor units per major unit — how price amounts are stored (AUD=100 cents, IDR=1). */
  currencyDivisor: number;
  /** Label for the first-level subdivision in this market. */
  regionLabel: string;
  regions: string[];
  enabled: boolean;
};

export const COUNTRIES: Country[] = [
  {
    code: "AU", name: "Australia", currency: "AUD", currencyLocale: "en-AU", currencyDivisor: 100,
    regionLabel: "State", enabled: true,
    regions: ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"],
  },
  {
    code: "NZ", name: "New Zealand", currency: "NZD", currencyLocale: "en-NZ", currencyDivisor: 100,
    regionLabel: "Region", enabled: true,
    regions: ["Auckland", "Bay of Plenty", "Canterbury", "Gisborne", "Hawke's Bay", "Manawatū-Whanganui",
      "Marlborough", "Nelson", "Northland", "Otago", "Southland", "Taranaki", "Tasman", "Waikato",
      "Wellington", "West Coast"],
  },
  {
    code: "US", name: "United States", currency: "USD", currencyLocale: "en-US", currencyDivisor: 100,
    regionLabel: "State", enabled: true,
    regions: ["AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA",
      "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM",
      "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA",
      "WV", "WI", "WY", "DC"],
  },
  {
    code: "GB", name: "United Kingdom", currency: "GBP", currencyLocale: "en-GB", currencyDivisor: 100,
    regionLabel: "Nation", enabled: true,
    regions: ["England", "Scotland", "Wales", "Northern Ireland"],
  },
  {
    code: "CA", name: "Canada", currency: "CAD", currencyLocale: "en-CA", currencyDivisor: 100,
    regionLabel: "Province", enabled: true,
    regions: ["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"],
  },
  {
    code: "IE", name: "Ireland", currency: "EUR", currencyLocale: "en-IE", currencyDivisor: 100,
    regionLabel: "Province", enabled: true,
    regions: ["Leinster", "Munster", "Connacht", "Ulster"],
  },
  {
    code: "SG", name: "Singapore", currency: "SGD", currencyLocale: "en-SG", currencyDivisor: 100,
    regionLabel: "Region", enabled: true,
    regions: ["Central", "East", "North", "North-East", "West"],
  },
  {
    code: "ZA", name: "South Africa", currency: "ZAR", currencyLocale: "en-ZA", currencyDivisor: 100,
    regionLabel: "Province", enabled: true,
    regions: ["Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal", "Limpopo", "Mpumalanga",
      "North West", "Northern Cape", "Western Cape"],
  },
  {
    code: "ID", name: "Indonesia", currency: "IDR", currencyLocale: "id-ID", currencyDivisor: 1,
    regionLabel: "Province", enabled: true,
    regions: ["DKI Jakarta", "Banten", "West Java", "Central Java", "East Java", "Yogyakarta", "Bali",
      "North Sumatra", "West Sumatra", "South Sumatra", "Riau", "Lampung", "South Sulawesi",
      "North Sulawesi", "East Kalimantan", "South Kalimantan", "West Nusa Tenggara", "Papua"],
  },
];

export const DEFAULT_COUNTRY_CODE = "AU";
/** Header market when the visitor has not chosen a country. Prices stay in AUD. */
export const INTERNATIONAL_MARKET = "INTL";
export const ENABLED_COUNTRIES = COUNTRIES.filter((c) => c.enabled);

/** "the United States" / "the United Kingdom"; other names stand alone. */
export function countryNameWithArticle(country: Pick<Country, "code" | "name">) {
  return country.code === "US" || country.code === "GB" ? `the ${country.name}` : country.name;
}

/** ISO country from a CDN geo header, or null when it is missing or not a live market. */
export function visitorCountryFromHeader(value: string | null | undefined) {
  if (!value) return null;
  const code = value.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return null;
  return ENABLED_COUNTRIES.some((country) => country.code === code) ? code : null;
}

/**
 * Saved choice wins. Otherwise use a recognised geo country as a browsing label only
 * (`explicit: false`), so checkout and catalogue amounts stay on the Australian price list.
 * No geo and no saved choice falls back to International.
 */
export function resolveMarket(stored: string | null, visitorCountry: string | null) {
  if (stored === INTERNATIONAL_MARKET) return { code: INTERNATIONAL_MARKET, explicit: true };
  if (stored && ENABLED_COUNTRIES.some((country) => country.code === stored)) return { code: stored, explicit: true };
  if (visitorCountry && ENABLED_COUNTRIES.some((country) => country.code === visitorCountry)) {
    return { code: visitorCountry, explicit: false };
  }
  return { code: INTERNATIONAL_MARKET, explicit: false };
}

/** Catalogue checkout country. Non-explicit geo browsing does not change the charged price list. */
export function billingCountryCode(market: { code: string; explicit: boolean }) {
  if (!market.explicit || market.code === INTERNATIONAL_MARKET) return DEFAULT_COUNTRY_CODE;
  return market.code;
}

export function getCountry(code: string | null | undefined): Country {
  return COUNTRIES.find((c) => c.code === code) ?? COUNTRIES[0];
}

/** Formats a stored integer price amount in the currency of the given country. */
export function formatListingPrice(amount: number, countryCode: string | null | undefined): string {
  const c = getCountry(countryCode);
  return formatMoney(amount, { currency: c.currency, currencyLocale: c.currencyLocale, divisor: c.currencyDivisor });
}

/** Major units (what the user types) → stored integer, per the country's divisor. */
export function toStoredAmount(major: number, countryCode: string): number {
  return Math.round(major * getCountry(countryCode).currencyDivisor);
}

/** Stored integer → major units (for pre-filling forms). */
export function toMajorAmount(stored: number, countryCode: string): number {
  return stored / getCountry(countryCode).currencyDivisor;
}

/** URL slug for a market landing page (e.g. "united-kingdom"). */
export function countrySlug(c: Country): string {
  return c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

/** Resolves a market landing slug ("new-zealand") or ISO code ("NZ") to a country. */
export function getCountryBySlug(slug: string | null | undefined): Country | null {
  if (!slug) return null;
  const s = slug.toLowerCase();
  return (
    COUNTRIES.find((c) => countrySlug(c) === s) ??
    COUNTRIES.find((c) => c.code.toLowerCase() === s) ??
    null
  );
}

/** Every market landing path, for navigation and the sitemap. */
export const MARKET_PATHS = ENABLED_COUNTRIES.map((c) => `/businesses-for-sale/${countrySlug(c)}`);

// ---------------------------------------------------------------------------
// Platform pricing in the visitor's market
// ---------------------------------------------------------------------------

/**
 * Indicative FX rates from 1 AUD → the market's currency. Plan prices are
 * authored in AUD (src/lib/plans.ts) and converted for display + checkout.
 * Keep in sync with supabase/functions/stripe-checkout/index.ts.
 */
export const FX_FROM_AUD: Record<string, number> = {
  AUD: 1,
  NZD: 1.09,
  USD: 0.66,
  GBP: 0.52,
  CAD: 0.9,
  EUR: 0.61,
  SGD: 0.89,
  ZAR: 12.2,
  IDR: 10500,
};

/** Sales tax applied at checkout, per market. */
export const TAX_BY_COUNTRY: Record<string, { rate: number; label: string }> = {
  AU: { rate: 0.1, label: "GST" },
  NZ: { rate: 0.15, label: "GST" },
  SG: { rate: 0.09, label: "GST" },
  GB: { rate: 0.2, label: "VAT" },
  IE: { rate: 0.23, label: "VAT" },
  ZA: { rate: 0.15, label: "VAT" },
  ID: { rate: 0.11, label: "VAT" },
  US: { rate: 0, label: "Tax" },
  CA: { rate: 0, label: "Tax" },
};

export function taxFor(countryCode: string) {
  return TAX_BY_COUNTRY[countryCode] ?? { rate: 0, label: "Tax" };
}

/**
 * Converts an AUD price (in cents) to the stored minor-unit amount of the
 * given market's currency (IDR is whole rupiah, so divisor 1).
 */
export function priceInCountry(audCents: number, countryCode: string): number {
  const c = getCountry(countryCode);
  const rate = FX_FROM_AUD[c.currency] ?? 1;
  const major = (audCents / 100) * rate;
  const rounded = c.currency === "IDR" ? Math.round(major / 1000) * 1000 : Math.round(major);
  return Math.round(rounded * c.currencyDivisor);
}

/** Formats an AUD-authored price in the visitor's market currency. */
export function formatPriceInCountry(audCents: number, countryCode: string): string {
  return formatListingPrice(priceInCountry(audCents, countryCode), countryCode);
}
