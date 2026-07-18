import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { DEFAULT_LOCALE, SITE_URL, localesForPath, localizedPath } from "@/lib/i18n";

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
          { path: "/pricing", changefreq: "monthly", priority: "0.7" },
          { path: "/valuation", changefreq: "monthly", priority: "0.7" },
          { path: "/advice", changefreq: "weekly", priority: "0.6" },
          { path: "/about", changefreq: "monthly", priority: "0.5" },
          { path: "/contact", changefreq: "monthly", priority: "0.5" },
          { path: "/sell", changefreq: "monthly", priority: "0.6" },
          { path: "/privacy", changefreq: "yearly", priority: "0.3" },
          { path: "/terms", changefreq: "yearly", priority: "0.3" },
        ];

        try {
          const { createClient } = await import("@supabase/supabase-js");
          const url = process.env.SUPABASE_URL;
          const key = process.env.SUPABASE_PUBLISHABLE_KEY;
          if (url && key) {
            const supa = createClient(url, key, {
              auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
            });
            const { data: listings } = await supa
              .from("listings")
              .select("slug, updated_at")
              .eq("status", "active")
              .order("updated_at", { ascending: false })
              .limit(5000);
            for (const l of listings ?? []) {
              if (!l.slug) continue;
              entries.push({
                path: `/listings/${l.slug}`,
                lastmod: l.updated_at ? new Date(l.updated_at).toISOString() : undefined,
                changefreq: "weekly",
                priority: "0.8",
              });
            }
            const { data: brokers } = await supa
              .from("profiles")
              .select("user_id, updated_at")
              .eq("account_type", "broker")
              .limit(5000);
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
        }

        // One <url> per (entry × locale the path resolves in). Paths on the
        // market surface ("/", "/listings") fan out across every live market
        // with a full xhtml:link hreflang cluster; single-URL pages (listing
        // details, broker profiles, content pages) stay single so the sitemap
        // never advertises URLs that would 404.
        const urls: string[] = [];
        for (const e of entries) {
          const locales = localesForPath(e.path);
          const alternates = [
            ...locales.map(
              (l) => `    <xhtml:link rel="alternate" hreflang="${l.hreflang}" href="${xmlEscape(SITE_URL + localizedPath(l, e.path))}"/>`,
            ),
            `    <xhtml:link rel="alternate" hreflang="x-default" href="${xmlEscape(SITE_URL + localizedPath(DEFAULT_LOCALE, e.path))}"/>`,
          ];
          for (const l of locales) {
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
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
