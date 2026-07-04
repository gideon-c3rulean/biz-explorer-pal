import { createServerFn } from "@tanstack/react-start";

// ————— Pure parsing (unit-testable) —————

export type ImportedMeta = {
  title: string | null;
  summary: string | null;
  description: string | null;
  image: string | null;
  state: string | null;
  priceCents: number | null;
  sourceUrl: string;
  host: string;
};

const AU_STATES = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"];

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ",
  eacute: "é", egrave: "è", agrave: "à", acirc: "â", ecirc: "ê",
  ouml: "ö", auml: "ä", uuml: "ü", ntilde: "ñ", ccedil: "ç",
  mdash: "—", ndash: "–", hellip: "…", rsquo: "’", lsquo: "‘",
  rdquo: "”", ldquo: "“",
};

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (m, name) => NAMED_ENTITIES[name.toLowerCase()] ?? m)
    .trim();
}

function metaContent(html: string, key: string): string | null {
  // matches <meta property="og:title" content="…"> and name=/content-first orderings
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']+)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${key}["']`, "i"),
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) return decodeEntities(m[1]);
  }
  return null;
}

function jsonLdBlocks(html: string): unknown[] {
  const out: unknown[] = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      const parsed = JSON.parse(m[1]);
      out.push(...(Array.isArray(parsed) ? parsed : [parsed]));
    } catch { /* malformed block — skip */ }
  }
  return out;
}

function priceFromJsonLd(blocks: unknown[]): number | null {
  for (const b of blocks) {
    if (!b || typeof b !== "object") continue;
    const obj = b as Record<string, any>;
    const offers = obj.offers ?? (String(obj["@type"] ?? "").toLowerCase() === "offer" ? obj : null);
    const offer = Array.isArray(offers) ? offers[0] : offers;
    const raw = offer?.price ?? offer?.lowPrice;
    const n = typeof raw === "string" ? parseFloat(raw.replace(/[^0-9.]/g, "")) : typeof raw === "number" ? raw : NaN;
    if (Number.isFinite(n) && n > 0) return Math.round(n * 100);
  }
  return null;
}

export function parseListingHtml(html: string, sourceUrl: string): ImportedMeta {
  const host = (() => { try { return new URL(sourceUrl).hostname; } catch { return ""; } })();

  const ogTitle = metaContent(html, "og:title");
  const docTitle = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const title = ogTitle || (docTitle ? decodeEntities(docTitle) : null);

  const ogDesc = metaContent(html, "og:description") || metaContent(html, "description");
  const image = metaContent(html, "og:image") || metaContent(html, "twitter:image");

  const blocks = jsonLdBlocks(html);
  const priceCents = priceFromJsonLd(blocks);

  // First AU state token in the metadata we trust (title + description).
  const haystack = `${title ?? ""} ${ogDesc ?? ""}`;
  const state = AU_STATES.find((s) => new RegExp(`\\b${s}\\b`).test(haystack)) ?? null;

  return {
    title: title?.slice(0, 200) ?? null,
    summary: ogDesc?.slice(0, 200) ?? null,
    description: ogDesc ?? null,
    image,
    state,
    priceCents,
    sourceUrl,
    host,
  };
}

// ————— Server-side fetch (SSRF-guarded) —————

function assertSafeUrl(raw: string): URL {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error("Not a valid URL"); }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("Only http(s) URLs are supported");
  const h = u.hostname.toLowerCase();
  const privatePatterns = [
    /^localhost$/, /^127\./, /^0\./, /^10\./, /^192\.168\./, /^169\.254\./,
    /^172\.(1[6-9]|2\d|3[01])\./, /^\[?::1\]?$/, /^\[?f[cd][0-9a-f]{2}:/i, /\.local$/,
  ];
  if (privatePatterns.some((re) => re.test(h))) throw new Error("This address can't be imported");
  return u;
}

export const fetchListingMeta = createServerFn({ method: "POST" })
  .validator((input: { url: string }) => {
    if (!input || typeof input.url !== "string" || !input.url.trim()) throw new Error("A URL is required");
    return { url: input.url.trim() };
  })
  .handler(async ({ data }): Promise<ImportedMeta> => {
    const u = assertSafeUrl(data.url);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch(u.toString(), {
        signal: controller.signal,
        redirect: "follow",
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; UtopiaBrokerImporter/1.0; +https://utopia.broker)",
          Accept: "text/html,application/xhtml+xml",
        },
      });
      if (!res.ok) throw new Error(`The page returned ${res.status}`);
      const ctype = res.headers.get("content-type") ?? "";
      if (!ctype.includes("html")) throw new Error("That URL isn't an HTML page");
      const html = (await res.text()).slice(0, 800_000);
      const meta = parseListingHtml(html, u.toString());
      if (!meta.title) throw new Error("Couldn't find a listing title on that page");
      return meta;
    } finally {
      clearTimeout(timer);
    }
  });
