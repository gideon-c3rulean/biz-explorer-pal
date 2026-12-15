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
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
  eacute: "é",
  egrave: "è",
  agrave: "à",
  acirc: "â",
  ecirc: "ê",
  ouml: "ö",
  auml: "ä",
  uuml: "ü",
  ntilde: "ñ",
  ccedil: "ç",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
};

function codePoint(value: number): string {
  if (!Number.isFinite(value) || value < 0 || value > 0x10ffff) return "";
  try {
    return String.fromCodePoint(value);
  } catch {
    return "";
  }
}

export function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => codePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => codePoint(Number(dec)))
    .replace(/&([a-z]+);/gi, (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match)
    .trim();
}

function metaContent(html: string, key: string): string | null {
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']+)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${key}["']`, "i"),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return decodeEntities(match[1]);
  }
  return null;
}

export function jsonLdBlocks(html: string): unknown[] {
  const out: unknown[] = [];
  const pattern = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    try {
      const parsed = JSON.parse(match[1] ?? "");
      out.push(...(Array.isArray(parsed) ? parsed : [parsed]));
    } catch {
      /* malformed block — skip */
    }
  }
  return out;
}

function priceFromJsonLd(blocks: unknown[]): number | null {
  for (const block of blocks) {
    if (!block || typeof block !== "object") continue;
    const obj = block as Record<string, unknown>;
    const offers =
      obj.offers ?? (String(obj["@type"] ?? "").toLowerCase() === "offer" ? obj : null);
    const offer = Array.isArray(offers) ? offers[0] : offers;
    if (!offer || typeof offer !== "object") continue;
    const raw =
      (offer as { price?: unknown; lowPrice?: unknown }).price ??
      (offer as { lowPrice?: unknown }).lowPrice;
    const amount =
      typeof raw === "string"
        ? parseFloat(raw.replace(/[^0-9.]/g, ""))
        : typeof raw === "number"
          ? raw
          : NaN;
    if (Number.isFinite(amount) && amount > 0) return Math.round(amount * 100);
  }
  return null;
}

/** Visible text with scripts and styles removed, for field extraction. */
export function listingPageText(html: string): string {
  return decodeEntities(
    html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " "),
  ).trim();
}

export function parseListingHtml(html: string, sourceUrl: string): ImportedMeta {
  const host = (() => {
    try {
      return new URL(sourceUrl).hostname;
    } catch {
      return "";
    }
  })();

  const ogTitle = metaContent(html, "og:title");
  const docTitle = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const title = ogTitle || (docTitle ? decodeEntities(docTitle) : null);
  const ogDesc = metaContent(html, "og:description") || metaContent(html, "description");
  const image = metaContent(html, "og:image") || metaContent(html, "twitter:image");
  const blocks = jsonLdBlocks(html);
  const priceCents = priceFromJsonLd(blocks);
  const haystack = `${title ?? ""} ${ogDesc ?? ""}`;
  const state = AU_STATES.find((code) => new RegExp(`\\b${code}\\b`).test(haystack)) ?? null;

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
