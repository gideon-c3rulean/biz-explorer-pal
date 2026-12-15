import { ENABLED_COUNTRIES, getCountry } from "./geo";
import { INDUSTRIES } from "./plans";
import { jsonLdBlocks, listingPageText, parseListingHtml } from "./listing-import-parse";
import type { ImportedListingInput } from "./listing-url-draft";
import { assertPublicHttpUrl } from "./url-guard";

const CURRENCY_COUNTRY: Record<string, string> = {
  AUD: "AU",
  NZD: "NZ",
  USD: "US",
  GBP: "GB",
  CAD: "CA",
  EUR: "IE",
  SGD: "SG",
  ZAR: "ZA",
  IDR: "ID",
};

const INDUSTRY_KEYWORDS: [string, string][] = [
  ["cafe", "Food & Drink"],
  ["café", "Food & Drink"],
  ["coffee", "Food & Drink"],
  ["restaurant", "Food & Drink"],
  ["bakery", "Food & Drink"],
  ["bar", "Food & Drink"],
  ["gym", "Health, Beauty & Fitness"],
  ["salon", "Health, Beauty & Fitness"],
  ["dental", "Health, Beauty & Fitness"],
  ["clinic", "Health, Beauty & Fitness"],
  ["pharmacy", "Health, Beauty & Fitness"],
  ["beauty", "Health, Beauty & Fitness"],
  ["fitness", "Health, Beauty & Fitness"],
  ["hotel", "Accommodation, Tourism & Leisure"],
  ["motel", "Accommodation, Tourism & Leisure"],
  ["tourism", "Accommodation, Tourism & Leisure"],
  ["leisure", "Accommodation, Tourism & Leisure"],
  ["cleaning", "Cleaning & Maintenance"],
  ["laundry", "Cleaning & Maintenance"],
  ["retail", "Retail"],
  ["hardware", "Retail"],
  ["shop", "Retail"],
  ["store", "Retail"],
  ["accounting", "Commercial Services"],
  ["consult", "Commercial Services"],
  ["manufactur", "Commercial Services"],
];

export type ExtractedListing = ImportedListingInput & {
  warnings: string[];
  host: string;
};

function plain(value: string): string {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function eachObject(
  node: unknown,
  visit: (value: Record<string, unknown>) => void,
  seen = new Set<unknown>(),
) {
  if (!node || typeof node !== "object" || seen.has(node)) return;
  seen.add(node);
  if (Array.isArray(node)) {
    for (const item of node) eachObject(item, visit, seen);
    return;
  }
  const record = node as Record<string, unknown>;
  visit(record);
  for (const value of Object.values(record)) eachObject(value, visit, seen);
}

function textValue(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value).trim();
  if (value && typeof value === "object" && "name" in value)
    return textValue((value as { name?: unknown }).name);
  return "";
}

function enabledCountry(value: string): string | null {
  const upper = value.trim().toUpperCase();
  if (ENABLED_COUNTRIES.some((country) => country.code === upper)) return upper;
  return ENABLED_COUNTRIES.find((country) => country.name.toUpperCase() === upper)?.code ?? null;
}

function countryFromHost(host: string): string | null {
  const name = host.toLowerCase().replace(/\.$/, "");
  const suffixes = [
    [".com.au", "AU"],
    [".net.au", "AU"],
    [".org.au", "AU"],
    [".co.nz", "NZ"],
    [".co.uk", "GB"],
    [".uk", "GB"],
    [".com.sg", "SG"],
    [".sg", "SG"],
    [".co.za", "ZA"],
    [".co.id", "ID"],
    [".id", "ID"],
    [".ie", "IE"],
    [".ca", "CA"],
    [".us", "US"],
    [".au", "AU"],
    [".nz", "NZ"],
  ] as const;
  return suffixes.find(([suffix]) => name.endsWith(suffix))?.[1] ?? null;
}

function majorAmount(raw: string, suffix?: string): number | null {
  const amount = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000_000) return null;
  const unit = suffix?.toLowerCase();
  const multiplier = unit === "m" || unit === "million" ? 1_000_000 : unit === "k" ? 1_000 : 1;
  const major = amount * multiplier;
  return major > 0 && major <= 1_000_000_000_000 ? major : null;
}

function labeledMoney(text: string, label: RegExp): number | null {
  const match = text.match(label);
  if (!match?.[1]) return null;
  return majorAmount(match[1], match[2]);
}

function mentions(haystack: string, word: string): boolean {
  if (word.length <= 4) return new RegExp(`\\b${word}\\b`, "i").test(haystack);
  return haystack.includes(word);
}

function industryFrom(text: string): { industry: string; inferred: boolean } {
  const haystack = text.toLowerCase();
  const named = INDUSTRIES.find((industry) => haystack.includes(industry.toLowerCase()));
  if (named) return { industry: named, inferred: false };
  const keyword = INDUSTRY_KEYWORDS.find(([word]) => mentions(haystack, word));
  if (keyword) return { industry: keyword[1], inferred: false };
  return { industry: "Miscellaneous", inferred: true };
}

function regionFor(country: string, text: string): string {
  const regions = getCountry(country).regions;
  const found = [...regions]
    .sort((a, b) => b.length - a.length)
    .find((region) => {
      const pattern = new RegExp(
        `(?:^|[^A-Za-z0-9])${region.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[^A-Za-z0-9]|$)`,
        "i",
      );
      return pattern.test(text);
    });
  return found ?? "";
}

/**
 * Map a public listing page onto the same fields a spreadsheet import stores.
 * Figures are taken only from the page; missing numbers stay empty.
 */
export function extractListingFromHtml(html: string, sourceUrl: string): ExtractedListing {
  const meta = parseListingHtml(html, sourceUrl);
  const title = plain(meta.title ?? "");
  if (title.length < 2) throw new Error("Couldn't find a listing title on that page.");

  const visible = listingPageText(html);
  const facts: {
    country: string | null;
    currency: string | null;
    city: string;
    region: string;
    price: number | null;
    category: string;
  } = { country: null, currency: null, city: "", region: "", price: null, category: "" };

  for (const block of jsonLdBlocks(html)) {
    eachObject(block, (record) => {
      const country = enabledCountry(textValue(record.addressCountry));
      if (country && !facts.country) facts.country = country;
      const currency = textValue(record.priceCurrency).toUpperCase();
      if (currency && !facts.currency) facts.currency = currency;
      const city = textValue(record.addressLocality);
      if (city && !facts.city) facts.city = city.slice(0, 80);
      const region = textValue(record.addressRegion);
      if (region && !facts.region) facts.region = region.slice(0, 80);
      const category = textValue(record.category);
      if (category && !facts.category) facts.category = category;
      const rawPrice = record.price ?? record.lowPrice;
      if (facts.price == null && (typeof rawPrice === "number" || typeof rawPrice === "string")) {
        const parsed = majorAmount(String(rawPrice).replace(/[^0-9.]/g, ""));
        if (parsed) facts.price = parsed;
      }
    });
  }

  const description = plain(meta.description || "").slice(0, 8000) || visible.slice(0, 1500);
  const summary = (meta.summary ? plain(meta.summary) : description).slice(0, 200);
  const readable = `${visible}\n${description}`;
  const evidence = `${title} ${description} ${facts.category} ${facts.region} ${facts.city}`;
  const country =
    facts.country ||
    (facts.currency ? CURRENCY_COUNTRY[facts.currency] : null) ||
    countryFromHost(meta.host) ||
    null;
  const countryInferred = !country;
  const resolvedCountry = country ?? "AU";
  const industry = industryFrom(`${facts.category} ${title} ${description}`);
  const price =
    facts.price ??
    labeledMoney(
      readable,
      /\b(?:asking(?:\s+price)?|price)\b[^$0-9]{0,24}\$?\s*([0-9][0-9,]*(?:\.\d+)?)\s*(million|m|k)?\b/i,
    );
  const revenue = labeledMoney(
    readable,
    /\b(?:annual\s+)?(?:revenue|turnover)\b[^$0-9]{0,24}\$?\s*([0-9][0-9,]*(?:\.\d+)?)\s*(million|m|k)?\b/i,
  );
  const ebitda = labeledMoney(
    readable,
    /\b(?:ebitda|net profit|sde|owners?'?\s+earnings)\b[^$0-9]{0,24}\$?\s*([0-9][0-9,]*(?:\.\d+)?)\s*(million|m|k)?\b/i,
  );
  const employees = Number(readable.match(/\b(\d{1,5})\s+employees?\b/i)?.[1]);
  const year = Number(
    readable.match(/\b(?:established|founded|since)\s+(?:in\s+)?((?:19|20)\d{2})\b/i)?.[1],
  );
  const warnings: string[] = [];
  if (countryInferred) warnings.push("Country was not on the page. Review it before you publish.");
  if (industry.inferred) warnings.push("Industry was not obvious. Review the category.");
  if (price == null) warnings.push("No asking price was found.");

  let image: string | null = null;
  if (meta.image?.startsWith("https://")) {
    try {
      assertPublicHttpUrl(meta.image);
      image = meta.image;
    } catch {
      image = null;
    }
  }

  const state =
    facts.region ||
    regionFor(resolvedCountry, evidence) ||
    (resolvedCountry === "AU" ? (meta.state ?? "") : "");
  if (!facts.country && facts.currency === "EUR") {
    warnings.push("Country was taken from the EUR price. Review it before you publish.");
  }
  return {
    source_url: sourceUrl,
    title: title.slice(0, 180),
    summary,
    description,
    industry: industry.industry,
    country: resolvedCountry,
    location_city: facts.city,
    location_state: state.slice(0, 80),
    price_major: price,
    price_label: "",
    revenue_major: revenue,
    ebitda_major: ebitda,
    employees:
      Number.isInteger(employees) && employees >= 0 && employees <= 100_000 ? employees : null,
    established_year: Number.isInteger(year) && year >= 1800 && year <= 2100 ? year : null,
    image_url: image,
    warnings,
    host: meta.host.replace(/\.$/, ""),
  };
}
