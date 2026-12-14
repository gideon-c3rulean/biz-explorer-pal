// Internationalisation registry — the single source of truth for every market
// the marketplace targets. Adding a country is a config change here, not a
// rewrite: SEO metadata, hreflang, the sitemap and currency formatting all read
// from this list.
//
// URL strategy: subdirectory per locale. The default market lives at the root
// (no prefix) and additional markets sit under a prefix (e.g. /id). Google
// treats each locale URL as a distinct, indexable page — which is what lets AU
// and Indonesia rank independently.

export const SITE_URL = "https://utopia.broker";

export type Locale = {
  /** Internal key. */
  code: string;
  /** BCP-47 tag for hreflang and <html lang>. */
  hreflang: string;
  /** Open Graph locale (underscored). */
  ogLocale: string;
  /** Human label for switchers. */
  label: string;
  /** ISO currency code for this market. */
  currency: string;
  /** Intl locale used to format currency/numbers/dates. */
  currencyLocale: string;
  /** Minor units per major unit (AUD=100 cents; IDR is effectively 1). */
  currencyDivisor: number;
  /** URL prefix; "" for the root/default market. */
  pathPrefix: string;
  /**
   * Whether this locale's pages actually resolve with localised content.
   * Only live locales get hreflang/sitemap entries — never point search
   * engines at untranslated 404s.
   */
  live: boolean;
};

export const LOCALES: Locale[] = [
  {
    code: "au",
    // English, not en-AU: the product is not an Australia-only site. AUD formatting stays en-AU below.
    hreflang: "en",
    ogLocale: "en_US",
    label: "English",
    currency: "AUD",
    currencyLocale: "en-AU",
    currencyDivisor: 100,
    pathPrefix: "",
    live: true,
  },
  {
    code: "id",
    hreflang: "id-ID",
    ogLocale: "id_ID",
    label: "Indonesia",
    currency: "IDR",
    currencyLocale: "id-ID",
    currencyDivisor: 1,
    pathPrefix: "/id",
    // Flip to true once /id routes resolve with Bahasa Indonesia content.
    live: false,
  },
];

export const DEFAULT_LOCALE: Locale = LOCALES[0];
export const LIVE_LOCALES: Locale[] = LOCALES.filter((l) => l.live);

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
 * hreflang alternate <link> objects for a canonical path — one per live locale
 * plus x-default. Safe to spread into a route's `links`.
 *
 * The key is lowercase `hreflang` (the standard HTML attribute) so the emitted
 * markup is `<link rel="alternate" hreflang="…">` exactly as crawlers expect;
 * cast because React's link typings only know the camelCase `hrefLang`.
 */
export function hreflangLinks(path: string): Array<Record<string, string>> {
  const links = LIVE_LOCALES.map((l) => ({
    rel: "alternate",
    hreflang: l.hreflang,
    href: localizedUrl(l, path),
  }));
  links.push({ rel: "alternate", hreflang: "x-default", href: localizedUrl(DEFAULT_LOCALE, path) });
  return links;
}

/** og:locale (+ og:locale:alternate for other live locales) meta objects. */
export function ogLocaleMeta(locale: Locale = DEFAULT_LOCALE): Array<Record<string, string>> {
  const meta = [{ property: "og:locale", content: locale.ogLocale }];
  for (const l of LIVE_LOCALES) {
    if (l.code !== locale.code) meta.push({ property: "og:locale:alternate", content: l.ogLocale });
  }
  return meta;
}
