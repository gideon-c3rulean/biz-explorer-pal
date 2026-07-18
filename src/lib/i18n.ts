// Internationalisation registry — the single source of truth for every market
// the marketplace targets. Adding a market is a config change here, not a
// rewrite: the /$locale market pages, SEO metadata, hreflang, the sitemap and
// the footer market switcher all read from this list.
//
// URL strategy: subdirectory per market. The default market (AU) lives at the
// root (no prefix) and every other market sits under a two-letter prefix
// (e.g. /nz, /id). Google treats each market URL as a distinct, indexable
// page — which is what lets Australia, Indonesia and the English-speaking
// markets rank independently for local search intent.
//
// Language vs market: locales are language+market pairs. English markets share
// the "en" message catalog (content differs by market: listings, currency,
// regions, meta); Indonesia uses the "id" catalog. See src/lib/translations.ts.
//
// Currency and regions are NOT duplicated here — each locale points at its
// country in src/lib/geo.ts via `countryCode`.

import type { Lang } from "./translations";

export const SITE_URL = "https://utopia.broker";

export type Locale = {
  /** Internal key; doubles as the URL segment for non-default markets. */
  code: string;
  /** BCP-47 tag for hreflang and <html lang>. */
  hreflang: string;
  /** Open Graph locale (underscored). */
  ogLocale: string;
  /** Content language — key into the message catalog. */
  language: Lang;
  /** Human label for switchers. */
  label: string;
  /** ISO 3166-1 alpha-2 link into the country registry (src/lib/geo.ts). */
  countryCode: string;
  /** URL prefix; "" for the root/default market. */
  pathPrefix: string;
  /**
   * Whether this market's pages actually resolve with market-specific
   * content. Only live locales get hreflang/sitemap entries — never point
   * search engines at 404s.
   */
  live: boolean;
};

export const LOCALES: Locale[] = [
  { code: "au", hreflang: "en-AU", ogLocale: "en_AU", language: "en", label: "Australia", countryCode: "AU", pathPrefix: "", live: true },
  { code: "nz", hreflang: "en-NZ", ogLocale: "en_NZ", language: "en", label: "New Zealand", countryCode: "NZ", pathPrefix: "/nz", live: true },
  { code: "us", hreflang: "en-US", ogLocale: "en_US", language: "en", label: "United States", countryCode: "US", pathPrefix: "/us", live: true },
  { code: "uk", hreflang: "en-GB", ogLocale: "en_GB", language: "en", label: "United Kingdom", countryCode: "GB", pathPrefix: "/uk", live: true },
  { code: "ca", hreflang: "en-CA", ogLocale: "en_CA", language: "en", label: "Canada", countryCode: "CA", pathPrefix: "/ca", live: true },
  { code: "ie", hreflang: "en-IE", ogLocale: "en_IE", language: "en", label: "Ireland", countryCode: "IE", pathPrefix: "/ie", live: true },
  { code: "sg", hreflang: "en-SG", ogLocale: "en_SG", language: "en", label: "Singapore", countryCode: "SG", pathPrefix: "/sg", live: true },
  { code: "za", hreflang: "en-ZA", ogLocale: "en_ZA", language: "en", label: "South Africa", countryCode: "ZA", pathPrefix: "/za", live: true },
  { code: "id", hreflang: "id-ID", ogLocale: "id_ID", language: "id", label: "Indonesia", countryCode: "ID", pathPrefix: "/id", live: true },
];

export const DEFAULT_LOCALE: Locale = LOCALES[0];
export const LIVE_LOCALES: Locale[] = LOCALES.filter((l) => l.live);
/** Live markets served by the /$locale routes (everything but the root market). */
export const MARKET_LOCALES: Locale[] = LIVE_LOCALES.filter((l) => l.pathPrefix !== "");

/** Resolves a /$locale URL segment to a market locale (undefined = 404). */
export function marketLocale(code: string | undefined): Locale | undefined {
  return MARKET_LOCALES.find((l) => l.code === code);
}

/**
 * The canonical paths that exist in every live market (the "market surface").
 * Only these fan out across locales in hreflang and the sitemap; every other
 * path is a single-URL page and must not claim alternates that would 404.
 */
export const LOCALIZED_PATHS: ReadonlySet<string> = new Set(["/", "/listings"]);

export function isLocalizedPath(path: string): boolean {
  return LOCALIZED_PATHS.has(path);
}

/** The locales a canonical path resolves in. */
export function localesForPath(path: string): Locale[] {
  return isLocalizedPath(path) ? LIVE_LOCALES : [DEFAULT_LOCALE];
}

/** Maps a canonical (unprefixed) path to its URL within a locale. */
export function localizedPath(locale: Locale, path: string): string {
  if (!locale.pathPrefix) return path;
  return path === "/" ? locale.pathPrefix : `${locale.pathPrefix}${path}`;
}

/** Absolute URL for a path within a locale. */
export function localizedUrl(locale: Locale, path: string): string {
  return `${SITE_URL}${localizedPath(locale, path)}`;
}

/** Detects the active locale from a pathname (falls back to default). */
export function localeFromPath(pathname: string): Locale {
  const match = LOCALES.find(
    (l) => l.pathPrefix && (pathname === l.pathPrefix || pathname.startsWith(`${l.pathPrefix}/`)),
  );
  return match ?? DEFAULT_LOCALE;
}

/**
 * hreflang alternate <link> objects for a canonical path — one per locale the
 * path resolves in, plus x-default (the root market). Safe to spread into a
 * route's `links`.
 *
 * The key is lowercase `hreflang` (the standard HTML attribute) so the emitted
 * markup is `<link rel="alternate" hreflang="…">` exactly as crawlers expect;
 * cast because React's link typings only know the camelCase `hrefLang`.
 */
export function hreflangLinks(path: string): Array<Record<string, string>> {
  const links = localesForPath(path).map((l) => ({
    rel: "alternate",
    hreflang: l.hreflang,
    href: localizedUrl(l, path),
  }));
  links.push({ rel: "alternate", hreflang: "x-default", href: localizedUrl(DEFAULT_LOCALE, path) });
  return links;
}

/**
 * og:locale meta for a page. Alternate og:locale entries are only emitted for
 * pages on the market surface (pass `path`) — single-URL pages have no locale
 * variants to advertise.
 */
export function ogLocaleMeta(locale: Locale = DEFAULT_LOCALE, path?: string): Array<Record<string, string>> {
  const meta = [{ property: "og:locale", content: locale.ogLocale }];
  if (path && isLocalizedPath(path)) {
    for (const l of LIVE_LOCALES) {
      if (l.code !== locale.code) meta.push({ property: "og:locale:alternate", content: l.ogLocale });
    }
  }
  return meta;
}
