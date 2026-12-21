import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { INDICATIVE_VALUATION_NOTICE } from "../src/lib/indicative-valuation";
import {
  UTOPIA_VALUE_UPSELL,
  UTOPIA_VALUE_UPSELL_HREF,
} from "../src/lib/utopia-value-upsell";

describe("Utopia Value valuation upsell", () => {
  test("points at Utopia Value with the DealCheck campaign tags", () => {
    const url = new URL(UTOPIA_VALUE_UPSELL_HREF);
    expect(url.origin).toBe("https://utopiavalue.co");
    expect(url.pathname).toBe("/");
    expect(url.searchParams.get("utm_source")).toBe("utopia_broker");
    expect(url.searchParams.get("utm_medium")).toBe("valuation_upsell");
    expect(url.searchParams.get("utm_campaign")).toBe("dealcheck");
    expect([...url.searchParams.keys()].sort()).toEqual([
      "utm_campaign",
      "utm_medium",
      "utm_source",
    ]);
    expect(UTOPIA_VALUE_UPSELL.href).toBe(UTOPIA_VALUE_UPSELL_HREF);
    expect(UTOPIA_VALUE_UPSELL_HREF).toBe(
      "https://utopiavalue.co?utm_source=utopia_broker&utm_medium=valuation_upsell&utm_campaign=dealcheck",
    );
  });

  test("copy covers buyers, owners, the PDF report, price and no account", () => {
    const copy = `${UTOPIA_VALUE_UPSELL.heading} ${UTOPIA_VALUE_UPSELL.body} ${UTOPIA_VALUE_UPSELL.cta}`;
    expect(copy).toContain("Buyers and owners");
    expect(copy).toContain("full multi-page PDF valuation report");
    expect(copy).toContain("13 methods + DSCR");
    expect(copy).toContain("US$29 one-off");
    expect(copy).toContain("No account or subscription is needed");
    expect(copy).toContain("Utopia Value");
    expect(copy).toContain("utopiavalue.co");
  });

  test("the results panel and share page both render the same upsell link", () => {
    const outcome = readFileSync(
      new URL("../src/components/site/ValuationOutcome.tsx", import.meta.url),
      "utf8",
    );
    expect(outcome).toContain("UTOPIA_VALUE_UPSELL");
    expect(outcome).toContain("href={UTOPIA_VALUE_UPSELL.href}");
    expect(outcome).toContain("<UtopiaValueUpsell />");
    expect(outcome).toContain("Create a free broker account");
    expect(outcome).toContain("valuationListingOffer");
    expect(outcome).toContain("{result.notice}");

    const instant = readFileSync(
      new URL("../src/components/site/InstantValuation.tsx", import.meta.url),
      "utf8",
    );
    expect(instant).toContain("<ValuationOutcome");
    expect(instant).toContain("not a formal valuation");
    expect(instant).toContain("INDICATIVE_VALUATION_NOTICE");

    const share = readFileSync(
      new URL("../src/routes/valuation.r.$id.tsx", import.meta.url),
      "utf8",
    );
    expect(share).toContain("<ValuationOutcome");
    expect(share).toContain("Not a formal valuation or financial advice");

    const page = readFileSync(new URL("../src/routes/valuation.tsx", import.meta.url), "utf8");
    expect(page).toContain("InstantValuation");
    expect(page).toContain("not a formal valuation");
  });

  test("keeps the indicative and no-guarantee notices on the free range", () => {
    expect(INDICATIVE_VALUATION_NOTICE).toContain("not a formal valuation");
    expect(INDICATIVE_VALUATION_NOTICE).toContain("No buyer, sale or price is guaranteed");
    const lead = readFileSync(new URL("../src/lib/valuation-lead.ts", import.meta.url), "utf8");
    expect(lead).toContain("INDICATIVE_VALUATION_NOTICE");
  });
});
