import { describe, expect, test } from "bun:test";
import { formatPayable } from "../src/lib/commerce-catalogue";
import { formatLocalCurrency, localMinorUnits, localPriceEstimate } from "../src/lib/display-fx";

const rates = { AUD: 1, USD: 0.65, GBP: 0.5, NZD: 1.1, IDR: 10000 };

describe("local price display", () => {
  test("Australian visitors keep the exact AUD amount", () => {
    expect(localPriceEstimate(21890, "AU", rates)).toBeNull();
    expect(formatPayable(21890)).toBe("A$218.90");
    expect(formatPayable(19900)).toBe("A$199");
  });

  test("a US visitor sees an approximate USD figure and the exact AUD charge", () => {
    const estimate = localPriceEstimate(19900, "US", rates);
    expect(estimate?.currency).toBe("USD");
    expect(estimate?.aud).toBe("A$199");
    expect(estimate?.local).toBe(
      formatLocalCurrency(localMinorUnits(19900, 0.65, 100), "USD", "en-US", 100),
    );
    expect(estimate?.local.startsWith("≈")).toBe(false);
    expect(localMinorUnits(19900, 0.65, 100)).toBe(12900);
  });

  test("UK and New Zealand use the same AUD charge with their own rates", () => {
    expect(localPriceEstimate(19900, "GB", rates)?.currency).toBe("GBP");
    expect(localMinorUnits(19900, 0.5, 100)).toBe(10000);
    expect(localPriceEstimate(19900, "NZ", rates)?.currency).toBe("NZD");
    expect(localMinorUnits(19900, 1.1, 100)).toBe(21900);
  });

  test("missing rates fall back to AUD", () => {
    expect(localPriceEstimate(19900, "US", null)).toBeNull();
    expect(localPriceEstimate(19900, "US", { AUD: 1 })).toBeNull();
    expect(localPriceEstimate(19900, "US", { AUD: 1, USD: 0 })).toBeNull();
  });

  test("Indonesian rupiah rounds to the nearest thousand", () => {
    expect(localMinorUnits(19900, 10000, 1)).toBe(1990000);
  });
});
