# SEO Audit & Optimisation

_Last run: 2026-07-12 — full sitewide audit against the AU (live) + international (staged) footprint._

This document records the state of on-page SEO for Utopia.Broker, what the last
audit found, and what was changed. It complements
[`INTERNATIONALIZATION.md`](./INTERNATIONALIZATION.md), which covers the
locale/country architecture that the SEO layer builds on.

## Architecture recap

SEO metadata is produced in three layers:

- **`src/lib/i18n.ts`** — locale registry (`LOCALES`, `LIVE_LOCALES`),
  `SITE_URL`, and helpers: `hreflangLinks(path)` (alternates + `x-default`),
  `ogLocaleMeta()`, `localizedUrl()`.
- **`src/lib/seo.ts`** — `pageMeta({title, description, path, image, locale})`
  returns `{ meta, links }` with title/description, Open Graph, Twitter,
  `og:locale`, canonical and hreflang. Used by all `PageShell`-based routes.
- **`src/routes/__root.tsx`** — sitewide defaults: `<html lang>`, default
  Open Graph image, `twitter:card`, and the `Organization` + `WebSite`
  (with `SearchAction`) JSON-LD.

Routes that render their own chrome (listings, brokers, listing detail) build
`meta`/`links` inline but call the same `hreflangLinks` / `ogLocaleMeta`
helpers so output stays consistent.

## Findings & fixes (this pass)

| # | Finding | Severity | Resolution |
|---|---------|----------|------------|
| 1 | No default `og:image` — shares of the homepage and any page without its own image rendered a blank social card. | High | Added a branded 1200×630 `public/og-image.png` and default `og:image` / `og:image:width|height|alt` + `twitter:card=summary_large_image` / `twitter:image` in `__root.tsx`. |
| 2 | Listing/broker card and gallery images had empty `alt=""`. | Medium | Descriptive alt text everywhere: `"{title} — {location}"` on cards, `"{title} — photo N"` on gallery thumbs, `"{name} logo"` on broker/seller logos. |
| 3 | No structured data for listing collections or broker directory. | Medium | `ItemList` JSON-LD on `/listings` and `/brokers` (first 24 items, absolute URLs). |
| 4 | Broker profile had no breadcrumb structured data. | Low | `BreadcrumbList` JSON-LD (Home › Brokers › name) on `/brokers/$id`. |
| 5 | `/advice` had rich guide content but no `FAQPage` markup. | Medium | `FAQPage` JSON-LD mirroring the four on-page guides (answers match visible copy — no cloaking). |
| 6 | Several full-chrome routes lacked a semantic `<main>` landmark (accessibility + content-extraction signal). | Low | Added `<main>` to the homepage, `/listings`, `/brokers`, `/brokers/$id` and listing detail. `PageShell` routes already had one. |
| 7 | `Organization` schema had no logo / served-area. | Low | Added `logo` (og-image) and `areaServed` (enabled country codes) in `__root.tsx`. |

## Already healthy (verified, no change needed)

- **Canonical + hreflang** on every indexable route, including `x-default`
  and `en-AU`; staged locales (`live: false`) are excluded until launched.
- **`robots.txt`** disallows `/dashboard`, `/account`, `/auth`, `/deals`,
  `/report`, `/embed` and points at the sitemap.
- **`noindex`** on private/auth/dashboard/deal-room/report/embed routes.
- **Locale-aware `sitemap.xml`** with `xhtml:link` alternates.
- **Per-route `<title>` and meta description** — every route defines `head()`.
- **One `<h1>` per page** (PageShell and each custom route render exactly one).
- **`Product`/`Offer` JSON-LD** on listing detail with correct currency per
  listing country.

## Verification

Run from the repo root:

```bash
bun run build          # production build succeeds
bunx tsc --noEmit      # no type errors
```

SSR output was spot-checked against a local dev server:

- `/` — default `og:image`, `twitter:card`, `Organization` + `WebSite` JSON-LD, one `<main>`.
- `/advice` — `FAQPage` with 4 `Question` entries; all 3 JSON-LD blocks parse.
- `/listings` — canonical, `hreflang` (`en-AU` + `x-default`), `<main>`.
- `/brokers` — canonical, `<main>`.

`ItemList` (listings/brokers) and `BreadcrumbList` (broker profile) render on
the client from live data; the `<script type="application/ld+json">` payloads
were confirmed to be valid JSON.

## Global rollout (follow-up pass)

The international layer went from staged to live in the pass after this
audit: nine markets (AU root + `/nz /us /uk /ca /ie /sg /za /id`) with real
SSR market pages, an en/id message catalog (the `/id` pages are in Bahasa
Indonesia), hreflang/sitemap fan-out gated to the paths that actually resolve
per market, per-path `<html lang>`, a footer market switcher and a
browser-language market hint. Full detail in
[`INTERNATIONALIZATION.md`](./INTERNATIONALIZATION.md).

## Backlog / next opportunities

- Per-listing OG images generated from the listing (title + price + hero) for
  richer link previews.
- `LocalBusiness` markup on broker profiles once address data is captured.
- Programmatic industry × region landing pages (`/businesses/{industry}/{region}`)
  to capture long-tail search once inventory supports it.
- Localised `og-image` variants per market (e.g. `id-ID`).
