import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { X, Globe2 } from "lucide-react";
import { MARKET_LOCALES, type Locale } from "@/lib/i18n";

const DISMISS_KEY = "ub-market-hint-dismissed";

/**
 * Suggests the visitor's home market from their browser language — a banner,
 * never a redirect (auto-redirecting by geo hides alternates from crawlers and
 * breaks users on VPNs; Google explicitly recommends suggesting instead).
 * Client-only by design: SSR output stays identical for every visitor.
 */
export function MarketHint() {
  const [market, setMarket] = useState<Locale | null>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem(DISMISS_KEY)) return;
      const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
      for (const raw of langs) {
        if (!raw) continue;
        const [lang, region] = raw.split("-");
        const match = MARKET_LOCALES.find(
          (l) =>
            (region && l.countryCode.toLowerCase() === region.toLowerCase()) ||
            (!region && l.language !== "en" && l.language === lang.toLowerCase()),
        );
        if (match) { setMarket(match); return; }
        // An explicit en-AU (etc.) preference means the root market is right —
        // stop at the first language we understand either way.
        if (lang.toLowerCase() === "en" && region) return;
      }
    } catch { /* no storage / no navigator — skip the hint */ }
  }, []);

  if (!market) return null;

  return (
    <div className="bg-brand/10 border-b border-brand/20">
      <div className="mx-auto max-w-7xl px-4 py-2.5 flex items-center gap-3 text-sm">
        <Globe2 className="size-4 text-brand shrink-0" aria-hidden />
        <p className="flex-1 min-w-0">
          Looking for businesses for sale in {market.label}?{" "}
          <Link to="/$locale" params={{ locale: market.code }} className="font-semibold text-brand hover:underline">
            Visit our {market.label} market ›
          </Link>
        </p>
        <button
          type="button"
          aria-label="Dismiss"
          onClick={() => {
            try { localStorage.setItem(DISMISS_KEY, "1"); } catch { /* ignore */ }
            setMarket(null);
          }}
          className="p-1 rounded hover:bg-brand/15 text-muted-foreground hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
