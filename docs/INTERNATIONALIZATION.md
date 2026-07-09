# Internationalisation & multi-market SEO

Goal: rank independently in each market (starting with **Australia** and
**Indonesia**) and make adding a country a config change, not a rewrite.

## URL strategy — subdirectory per locale

The default market (AU) lives at the **root**; additional markets sit under a
prefix:

```
https://utopia.broker/            → Australia (en-AU, default / x-default)
https://utopia.broker/listings    → AU listings
https://utopia.broker/id          → Indonesia (id-ID)   ← staged
https://utopia.broker/id/listings → ID listings         ← staged
```

Subdirectories were chosen over subdomains/ccTLDs because they inherit the
root domain's authority and are the cheapest to operate on one deployment.
Google treats each locale URL as a distinct, indexable page, which is what
lets AU and ID rank separately for local queries.

## Single source of truth — `src/lib/i18n.ts`

Every market is one entry in `LOCALES` (hreflang, og:locale, currency,
currency divisor, path prefix, and a `live` flag). Everything else reads from
it:

- **`pageMeta` / `hreflangLinks`** (`src/lib/seo.ts`) — every indexable page
  emits `<link rel="alternate" hreflang="…">` for each **live** locale plus
  `x-default`, a locale-correct canonical, and `og:locale` (+ alternates).
- **`<html lang>`** and the root `og:locale` come from `DEFAULT_LOCALE`.
- **`sitemap.xml`** emits one `<url>` per (page × live locale) with
  `xhtml:link` hreflang alternates; adding a market fans every URL out.
- **`formatMoney`** (`src/lib/plans.ts`) formats in a locale's currency
  (AUD cents ÷100; IDR ÷1).

### The `live` flag

Only `live` locales get hreflang/sitemap entries. This is deliberate: pointing
search engines at untranslated pages that 404 (or duplicate English content)
**hurts** rankings. AU is live; **ID is staged (`live: false`)** until its
pages actually resolve with Bahasa Indonesia content.

## Activating Indonesia

1. Add localised routing under the `/id` prefix (a `$locale` layout segment or
   a parallel route tree) so every `/id/*` path resolves.
2. Translate UI copy + page metadata to Bahasa Indonesia (title/description
   per route; a string catalogue keyed by locale).
3. Give listings a `currency` column (default `AUD`) so ID listings store and
   display IDR via `formatMoney` — AUD "cents" don't map to IDR.
4. Flip `live: true` on the `id` locale in `src/lib/i18n.ts`.

On step 4, hreflang alternates, `og:locale:alternate`, and the sitemap begin
including `id-ID`/`/id` automatically — no other code changes.

## Multi-country data layer (backend)

`src/lib/geo.ts` is the single source of truth for markets the **data** layer
supports — currently AU, NZ, US, GB, CA, IE, SG, ZA and ID. Each country
defines its currency, `currencyDivisor` (how amounts are stored — AUD in cents,
IDR in whole rupiah), region label and first-level regions.

- `listings.country` + `profiles.country` columns (migration
  `20260704000000_listing_country.sql`), default `AU`; currency is **derived**
  from the country (no redundant currency column).
- Sell + edit forms: a Country selector drives the region dropdown (labelled
  per market — State/Province/Region) and the price/financial inputs
  (labelled in that country's currency; stored via the country's divisor).
- Browse: a country filter; region and price-band filters scope to the chosen
  country (a price band only means something within one currency).
- Every listing price renders in its own currency via `formatListingPrice`
  (cards, detail, dashboard) and the Product/Offer structured data uses the
  listing's `priceCurrency`.

`enabled` (selectable for data) is separate from a locale's SEO `live` flag:
all nine countries are enabled for listing/search today, while dedicated SEO
locale routes light up per market as content is added.

## What already works (AU, today)

- Correct `en-AU` hreflang + `x-default` on all indexable pages, matching
  canonical.
- `<html lang="en-AU">`, `og:locale=en_AU`, Organization/WebSite +
  Product/BreadcrumbList structured data.
- Locale-aware sitemap and currency formatting.
