import { useEffect, useRef, useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Globe, Check, ChevronDown } from "lucide-react";
import {
  ENABLED_COUNTRIES,
  INTERNATIONAL_MARKET,
  billingCountryCode,
  getCountry,
  resolveMarket,
} from "@/lib/geo";

const STORAGE_KEY = "ub.market";

function useVisitorCountry() {
  return useRouterState({
    select: (state) => {
      const root = state.matches.find((match) => match.routeId === "__root__");
      const data = root?.loaderData as { visitorCountry?: string | null } | undefined;
      return data?.visitorCountry ?? null;
    },
  });
}

/** Browsing market. Geo sets the label only; billing stays on the Australian price list until the visitor chooses. */
export function useMarket() {
  const visitorCountry = useVisitorCountry();
  const [market, setMarket] = useState(() => resolveMarket(null, null));

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored !== null) {
      setMarket(resolveMarket(stored, null));
      return;
    }
    if (visitorCountry) setMarket(resolveMarket(null, visitorCountry));
  }, [visitorCountry]);

  function choose(next: string) {
    const code = next === INTERNATIONAL_MARKET || ENABLED_COUNTRIES.some((country) => country.code === next)
      ? next
      : INTERNATIONAL_MARKET;
    setMarket({ code, explicit: true });
    try {
      window.localStorage.setItem(STORAGE_KEY, code);
    } catch {
      /* storage unavailable — selection stays in-memory */
    }
  }

  const browsing = market.code === INTERNATIONAL_MARKET ? null : getCountry(market.code);
  const billingCountry = billingCountryCode(market);
  return {
    code: market.code,
    explicit: market.explicit,
    country: browsing ?? getCountry(billingCountry),
    billingCountry,
    choose,
  };
}

/** Market picker. Prices stay in AUD until a visitor explicitly chooses another market. */
export function MarketSwitcher({ className = "" }: { className?: string }) {
  const { code, explicit, choose } = useMarket();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const nav = useNavigate();
  const international = code === INTERNATIONAL_MARKET;
  const browsing = international ? null : getCountry(code);
  const currencyLabel = !explicit || international ? "AUD" : browsing?.currency ?? "AUD";
  const marketName = browsing?.name ?? "International";

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  function select(next: string) {
    choose(next);
    setOpen(false);
    if (next === INTERNATIONAL_MARKET) nav({ to: "/listings", search: {} });
    else nav({ to: "/listings", search: { country: next } });
  }

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Market: ${marketName} (${currencyLabel})`}
        className="inline-flex items-center gap-1.5 border border-border px-3 py-1.5 text-[13px] text-muted-foreground hover:text-foreground hover:border-foreground/30 transition"
      >
        <Globe className="size-4" />
        <span className="font-medium">{international ? "INTL" : code}</span>
        <span className="text-muted-foreground hidden sm:inline">{currencyLabel}</span>
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute right-0 z-50 mt-2 w-64 max-h-80 overflow-auto border border-border bg-card p-1.5 shadow-lg"
        >
          <p className="px-3 py-2 text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Choose your market</p>
          <button
            role="option"
            aria-selected={international}
            onClick={() => select(INTERNATIONAL_MARKET)}
            className="w-full flex items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted"
          >
            <span>International</span>
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              AUD
              {international && <Check className="size-4 text-brand" />}
            </span>
          </button>
          {ENABLED_COUNTRIES.map((c) => (
            <button
              key={c.code}
              role="option"
              aria-selected={c.code === code}
              onClick={() => select(c.code)}
              className="w-full flex items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted"
            >
              <span>{c.name}</span>
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                {c.currency}
                {c.code === code && <Check className="size-4 text-brand" />}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
