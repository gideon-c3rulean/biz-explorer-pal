import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { LIVE_LOCALES, SITE_URL, localizedPath } from "@/lib/i18n";
import { MARKET_PATHS, ENABLED_COUNTRIES, countrySlug } from "@/lib/geo";

interface SitemapEntry {
  path: string; // canonical, unprefixed (e.g. "/listings")
  lastmod?: string;
  changefreq?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: string;
}

const xmlEscape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const entries: SitemapEntry[] = [
          { path: "/", changefreq: "daily", priority: "1.0" },
          { path: "/listings", changefreq: "hourly", priority: "0.9" },
          { path: "/brokers", changefreq: "weekly", priority: "0.8" },
          { path: "/demo", changefreq: "monthly", priority: "0.8" },
          { path: "/pricing", changefreq: "monthly", priority: "0.7" },
          { path: "/valuation", changefreq: "monthly", priority: "0.7" },
          { path: "/advice", changefreq: "weekly", priority: "0.6" },
          { path: "/about", changefreq: "monthly", priority: "0.5" },
          { path: "/contact", changefreq: "monthly", priority: "0.5" },
          { path: "/sell", changefreq: "monthly", priority: "0.6" },
          { path: "/privacy", changefreq: "yearly", priority: "0.3" },
          { path: "/terms", changefreq: "yearly", priority: "0.3" },
          ...MARKET_PATHS.map((path) => ({ path, changefreq: "daily" as const, priority: "0.9" })),
          ...ENABLED_COUNTRIES.map(country=>({path:`/for-brokers/${countrySlug(country)}`,changefreq:'monthly' as const,priority:'0.8'})),
        ];

        try {
          const { createClient } = await import("@supabase/supabase-js");
          const url = process.env["SUPABASE_URL"];
          const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
          if (!url || !key) throw new Error("Public sitemap configuration unavailable");
          {
            const supa = createClient(url, key, {
              auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
              global: { fetch: (input, init) => {
                const headers = new Headers(init?.headers);
                if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
                headers.set("apikey", key);
                return fetch(input, { ...init, headers });
              } },
            });
            // PostgREST caps a response at 1000 rows, so page through the
            // catalogue up to the sitemap ceiling.
            const PAGE = 1000;
            const MAX_LISTING_URLS = 40000;
            const listings: Array<{ slug: string | null; updated_at: string | null }> = [];
            for (let from = 0; from < MAX_LISTING_URLS; from += PAGE) {
              const { data: page, error } = await supa
                .from("listings")
                .select("slug, updated_at")
                .eq("status", "active")
                .eq("is_confidential", false)
                .order("updated_at", { ascending: false })
                .range(from, from + PAGE - 1);
              if (error) throw new Error("Public listing sitemap read failed");
              if (!page || page.length === 0) break;
              listings.push(...page);
              if (page.length < PAGE) break;
            }
            for (const l of listings ?? []) {
              if (!l.slug) continue;
              entries.push({
                path: `/listings/${l.slug}`,
                lastmod: l.updated_at ? new Date(l.updated_at).toISOString() : undefined,
                changefreq: "weekly",
                priority: "0.8",
              });
            }
            const { data: brokers, error: brokerError } = await supa
              .from("public_profiles")
              .select("user_id, updated_at")
              .eq("account_type", "broker")
              .limit(5000);
            if (brokerError) throw new Error("Public broker sitemap read failed");
            for (const b of brokers ?? []) {
              entries.push({
                path: `/brokers/${b.user_id}`,
                lastmod: b.updated_at ? new Date(b.updated_at).toISOString() : undefined,
                changefreq: "weekly",
                priority: "0.6",
              });
            }
          }
        } catch (e) {
          console.error("sitemap dynamic fetch failed", e);
          return new Response("Sitemap temporarily unavailable", { status: 503, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
        }

        // One <url> per (entry × live locale), each carrying xhtml:link
        // hreflang alternates for every live locale + x-default. With one live
        // locale this is a standard single-locale sitemap; adding a market to
        // the registry fans every URL out automatically.
        const defaultLocale = LIVE_LOCALES[0];
        const urls: string[] = [];
        for (const e of entries) {
          const alternates = [
            ...LIVE_LOCALES.map(
              (l) => `    <xhtml:link rel="alternate" hreflang="${l.hreflang}" href="${xmlEscape(SITE_URL + localizedPath(l, e.path))}"/>`,
            ),
            `    <xhtml:link rel="alternate" hreflang="x-default" href="${xmlEscape(SITE_URL + localizedPath(defaultLocale, e.path))}"/>`,
          ];
          for (const l of LIVE_LOCALES) {
            urls.push(
              [
                `  <url>`,
                `    <loc>${xmlEscape(SITE_URL + localizedPath(l, e.path))}</loc>`,
                e.lastmod ? `    <lastmod>${e.lastmod}</lastmod>` : null,
                e.changefreq ? `    <changefreq>${e.changefreq}</changefreq>` : null,
                e.priority ? `    <priority>${e.priority}</priority>` : null,
                ...alternates,
                `  </url>`,
              ]
                .filter(Boolean)
                .join("\n"),
            );
          }
        }

        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">`,
          ...urls,
          `</urlset>`,
        ].join("\n");

        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml",
            "Cache-Control": "public, max-age=21600",
          },
        });
      },
    },
  },
});
