import { formatPayable } from "./commerce-catalogue";
import { getCountry, INTERNATIONAL_MARKET } from "./geo";

/** Units of foreign currency for one Australian dollar. AUD is always 1. */
export type AudRates = Record<string, number>;

export function localMinorUnits(audCents: number, rate: number, divisor: number) {
  const major = (audCents / 100) * rate;
  if (divisor <= 1) return Math.round(major / 1000) * 1000;
  return Math.round(major) * divisor;
}

export function formatLocalCurrency(minor: number, currency: string, locale: string, divisor: number) {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(minor / divisor);
}

/** Approximate local figure for an exact AUD charge. Null keeps the AUD display. */
export function localPriceEstimate(audCents: number, countryCode: string, rates: AudRates | null) {
  if (!rates || countryCode === "AU" || countryCode === INTERNATIONAL_MARKET) return null;
  const country = getCountry(countryCode);
  if (country.currency === "AUD") return null;
  const rate = rates[country.currency];
  if (!Number.isFinite(rate) || rate <= 0) return null;
  const minor = localMinorUnits(audCents, rate, country.currencyDivisor);
  return {
    local: formatLocalCurrency(minor, country.currency, country.currencyLocale, country.currencyDivisor),
    aud: formatPayable(audCents),
    currency: country.currency,
  };
}
