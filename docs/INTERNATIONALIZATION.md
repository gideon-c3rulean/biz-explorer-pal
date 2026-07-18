# Internationalisation & multi-market SEO

Goal: rank independently in **every market we serve** — Australia, New
Zealand, the United States, the United Kingdom, Canada, Ireland, Singapore,
South Africa and Indonesia — and make adding a market a config change, not a
rewrite. **All nine markets are live.**

## URL strategy — subdirectory per market

The default market (AU) lives at the **root**; every other market sits under a
two-letter prefix served by the `/$locale` route tree:

```
https://utopia.broker/            → Australia (en-AU, default / x-default)
https://utopia.broker/listings    → AU listings (full browse + filters)
https://utopia.broker/nz          → New Zealand market home (en-NZ)
https://utopia.broker/nz/listings → NZ listings (SSR, country-filtered)
https://utopia.broker/uk          → United Kingdom (en-GB)  …/us /ca /ie /sg /za
https://utopia.broker/id          → Indonesia (id-ID, Bahasa Indonesia)
https://utopia.broker/id/listings → ID listings (Bahasa Indonesia)
```

Subdirectories were chosen over subdomains/ccTLDs because they inherit the
root domain's authority and are the cheapest to operate on one deployment.
Google treats each market URL as a distinct, indexable page, which is what
lets each market rank separately for local queries ("business for sale
Auckland", "bisnis dijual Jakarta").

## The market surface vs single-URL pages

Only the paths in `LOCALIZED_PATHS` (`src/lib/i18n.ts`) — currently `/` and
`/listings` — exist in every market and fan out across locales in hreflang and
the sitemap. Everything else (listing details, broker profiles, pricing,
advice, legal) is a **single-URL page**: it emits only its own canonical +
`en-AU`/`x-default`, so search engines are never pointed at alternates that
would 404. Growing the market surface = adding the path to `LOCALIZED_PATHS`
and giving the `/$locale` tree a route for it.

## Single source of truth — `src/lib/i18n.ts`

Every market is one entry in `LOCALES`: hreflang, og:locale, **language**
(message-catalog key), label, **countryCode** (link into the data-layer
country registry), path prefix and a `live` flag. Currency and regions are
*not* duplicated here — they come from the country via `src/lib/geo.ts`.
Everything else reads from the registry:

- **`/$locale` routes** (`src/routes/$locale/`) — a layout guard 404s unknown
  codes; `index.tsx` is the localized market homepage (SSR featured listings,
  localized hero/value props/CTAs); `listings.tsx` is the SSR country-filtered
  browse with industry/region/sort filters. Content language comes from the
  locale's `language` via the message catalog.
- **`pageMeta` / `hreflangLinks`** (`src/lib/seo.ts`) — market-surface pages
  emit the full hreflang cluster (all live locales + `x-default`), a
  locale-correct canonical and `og:locale` (+ alternates); single-URL pages
  emit only their own locale.
- **`<html lang>`** follows the pathname (`localeFromPath` in `__root.tsx`):
  `id-ID` under `/id`, `en-NZ` under `/nz`, `en-AU` elsewhere.
- **`sitemap.xml`** — market-surface paths emit one `<url>` per live locale
  with the full `xhtml:link` cluster; single-URL pages stay single.
- **Footer market switcher** (`SiteFooter`) — crawlable internal links to
  every market hub, so the hubs are discovered without external links.
- **`MarketHint`** — suggests the visitor's market from browser language as a
  dismissible banner. Never a geo-redirect: auto-redirects hide alternates
  from crawlers and break VPN users; Google recommends suggesting instead.

## Language layer — `src/lib/translations.ts`

Locales are language+market pairs. All English markets share the `en` catalog
(parameterised by market name); Indonesia uses the `id` catalog (Bahasa
Indonesia). The `Messages` type keeps the catalogs structurally identical, so
adding a language is: add the catalog, point locales at it. Market pages,
their meta titles/descriptions and their empty states all render from the
catalog — the `/id` pages are genuinely in Indonesian, not translated chrome
over English content.

### The `live` flag

Only `live` locales get hreflang/sitemap entries and a `/$locale` page. This
stays deliberate: pointing search engines at pages that 404 or duplicate
English content **hurts** rankings. If a future market is added to the
registry before its content is ready, stage it with `live: false`.

## Multi-country data layer (backend)

`src/lib/geo.ts` is the single source of truth for markets the **data** layer
supports. Each country defines its currency, `currencyDivisor` (how amounts
are stored — AUD in cents, IDR in whole rupiah), region label and first-level
regions.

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
- Market pages filter listings by the locale's `countryCode`. If the hosted
  DB hasn't applied the country migration yet, market grids degrade to an
  empty state instead of erroring (`apply-pending-migrations.sql` closes the
  gap).

`enabled` (selectable for data) remains separate from a locale's SEO `live`
flag — they usually agree, but either can lead the other during a rollout.

## Verified behaviour (SSR-checked)

- `/id` renders `<html lang="id-ID">`, Indonesian title/meta/content,
  `og:locale=id_ID`, canonical `/id`, 9-locale hreflang cluster + `x-default`.
- `/nz` + `/nz/listings` render en-NZ meta with market-scoped canonicals; the
  hreflang cluster on `/listings` and `/nz/listings` is symmetric.
- Sitemap: `/` and `/listings` fan out ×9 with full alternates; `/pricing`
  etc. appear once; no phantom `/nz/pricing` URLs.
- `/au` 404s (the root serves AU); unknown codes (`/xx`) 404; static routes
  (`/about`, …) outrank the `$locale` segment.

## Next opportunities

- Programmatic long-tail pages per market (`/{market}/listings?industry=…` →
  dedicated industry/region landing pages) once inventory supports them.
- Translate remaining chrome (header nav, listing cards) for `id`.
- Localised OG images per market.
- Local pricing plans (market-currency billing) — pricing is AUD-only today,
  which is why `/pricing` stays a single-URL page.
