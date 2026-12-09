import { DEFAULT_LOCALE, hreflangLinks, localizedUrl, ogLocaleMeta, type Locale } from "./i18n";

// Re-exported for the many callers that import SITE_URL from "@/lib/seo".
export { SITE_URL } from "./i18n";

/**
 * Builds a consistent, locale-aware head block for a page:
 * title/description, Open Graph + Twitter, og:locale(+alternates), a canonical
 * pointing at the current locale's URL, and hreflang alternates for every live
 * locale (+ x-default). `path` is the canonical, unprefixed path (e.g.
 * "/pricing"); locale defaults to the primary market (AU).
 */
export function pageMeta({
  title,
  description,
  path,
  image,
  locale = DEFAULT_LOCALE,
}: {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  locale?: Locale;
}) {
  const url = localizedUrl(locale, path);
  const meta: Array<Record<string, string>> = [
    { title },
    { name: "description", content: description },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { property: "og:url", content: url },
    ...ogLocaleMeta(locale),
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:card", content: "summary_large_image" },
  ];
  if (image && /^https:\/\//.test(image)) {
    meta.push({ property: "og:image", content: image });
    meta.push({ name: "twitter:image", content: image });
  }
  return {
    meta,
    links: [{ rel: "canonical", href: url }, ...hreflangLinks(path)],
  };
}
