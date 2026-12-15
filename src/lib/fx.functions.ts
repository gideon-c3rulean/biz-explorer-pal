import { createServerFn } from "@tanstack/react-start";
import type { AudRates } from "./display-fx";

const DAY_MS = 24 * 60 * 60 * 1000;
const SOURCE = "https://api.frankfurter.app/latest?from=AUD";

let cache: { at: number; rates: AudRates } | null = null;

/** ECB rates via Frankfurter, cached for a day. Null means show AUD only. */
export async function loadAudRates(): Promise<AudRates | null> {
  if (cache && Date.now() - cache.at < DAY_MS) return cache.rates;
  try {
    const response = await fetch(SOURCE, { signal: AbortSignal.timeout(4000) });
    if (!response.ok) return cache?.rates ?? null;
    const body = (await response.json()) as { rates?: Record<string, number> };
    const rates = body.rates;
    if (!rates || typeof rates.USD !== "number") return cache?.rates ?? null;
    cache = { at: Date.now(), rates: { AUD: 1, ...rates } };
    return cache.rates;
  } catch {
    return cache?.rates ?? null;
  }
}

export const getAudRates = createServerFn({ method: "GET" }).handler(async () => loadAudRates());
