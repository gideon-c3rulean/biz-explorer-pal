import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Globe, Check, ChevronDown } from "lucide-react";
import { ENABLED_COUNTRIES, getCountry, DEFAULT_COUNTRY_CODE } from "@/lib/geo";

const STORAGE_KEY = "ub.market";

/** Reads the visitor's preferred market (client-only; safe default for SSR). */
export function useMarket() {
  const [code, setCode] = useState(DEFAULT_COUNTRY_CODE);

  useEffect(() => {
    const stored = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null;
    if (stored && ENABLED_COUNTRIES.some((c) => c.code === stored)) setCode(stored);
  }, []);

  function choose(next: string) {
    setCode(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage unavailable — selection stays in-memory */
    }
  }

  return { code, country: getCountry(code), choose };
}

/** Market + currency picker, in the spirit of a global product's locale menu. */
export function MarketSwitcher({ className = "" }: { className?: string }) {
  const { code, country, choose } = useMarket();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const nav = useNavigate();

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Market: ${country.name} (${country.currency})`}
        className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-[13px] text-foreground/80 hover:text-foreground hover:border-brand transition"
      >
        <Globe className="size-4" />
        <span className="font-medium">{code}</span>
        <span className="text-muted-foreground hidden sm:inline">{country.currency}</span>
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute right-0 z-50 mt-2 w-64 max-h-80 overflow-auto rounded-2xl border border-border bg-card p-1.5 shadow-xl"
        >
          <p className="px-3 py-2 text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Choose your market</p>
          {ENABLED_COUNTRIES.map((c) => (
            <button
              key={c.code}
              role="option"
              aria-selected={c.code === code}
              onClick={() => {
                choose(c.code);
                setOpen(false);
                nav({ to: "/listings", search: { country: c.code } });
              }}
              className="w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-muted"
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
