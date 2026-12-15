import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getAudRates } from "@/lib/fx.functions";
import type { AudRates } from "@/lib/display-fx";

const RatesContext = createContext<AudRates | null>(null);

export function AudRatesProvider({ children }: { children: ReactNode }) {
  const load = useServerFn(getAudRates);
  const [rates, setRates] = useState<AudRates | null>(null);
  useEffect(() => {
    let current = true;
    void load()
      .then((next) => {
        if (current) setRates(next);
      })
      .catch(() => {
        if (current) setRates(null);
      });
    return () => {
      current = false;
    };
  }, [load]);
  return <RatesContext.Provider value={rates}>{children}</RatesContext.Provider>;
}

export function useAudRates() {
  return useContext(RatesContext);
}
