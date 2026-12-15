import { describe, expect, test } from "bun:test";
import {
  assessBrokerDirectory,
  brokerDirectoryMode,
  isHouseBroker,
  isPublicBroker,
} from "../src/lib/broker-directory";
import {
  billingCountryCode,
  countryNameWithArticle,
  resolveMarket,
  visitorCountryFromHeader,
} from "../src/lib/geo";
import { robotsHeaderFromHtml } from "../src/lib/robots-header";

describe("founding broker directory", () => {
  test("the house account is never a public broker", () => {
    const house = {
      user_id: "house",
      company_name: "Utopia Capital",
      website: "https://utopiacapfin.com/",
      verified: true,
    };
    expect(isHouseBroker(house)).toBe(true);
    expect(isPublicBroker(house, 1000)).toBe(false);
  });
  test("a real listing or an approved verification qualifies, demonstrations do not", () => {
    const firm = { user_id: "firm", company_name: "North Shore Advisers", verified: false };
    expect(isPublicBroker(firm, 0)).toBe(false);
    expect(isPublicBroker(firm, 1)).toBe(true);
    expect(isPublicBroker({ ...firm, verified: true }, 0)).toBe(true);
  });
  test("the directory stays in founding mode until ten real brokers", () => {
    expect(brokerDirectoryMode(9)).toBe("founding");
    expect(brokerDirectoryMode(10)).toBe("open");
    const profiles = [
      { user_id: "house", company_name: "Utopia Capital", website: "https://utopiacapfin.com" },
      { user_id: "real", company_name: "Harbour Advisers", verified: false },
    ];
    const assessed = assessBrokerDirectory(profiles, ["house", "house", "real"]);
    expect(assessed.mode).toBe("founding");
    expect(assessed.realCount).toBe(1);
    expect(assessed.brokers.map((broker) => broker.user_id)).toEqual(["real"]);
    expect(assessed.brokers[0]?.listingCount).toBe(1);
  });
});

describe("international market defaults", () => {
  test("country names take an article only where English needs one", () => {
    expect(countryNameWithArticle({ code: "US", name: "United States" })).toBe("the United States");
    expect(countryNameWithArticle({ code: "GB", name: "United Kingdom" })).toBe(
      "the United Kingdom",
    );
    expect(countryNameWithArticle({ code: "AU", name: "Australia" })).toBe("Australia");
  });
  test("geo browsing does not change the charged price list", () => {
    expect(visitorCountryFromHeader("us")).toBe("US");
    expect(visitorCountryFromHeader("XX")).toBe(null);
    expect(visitorCountryFromHeader("FR")).toBe(null);
    const geo = resolveMarket(null, "US");
    expect(geo).toEqual({ code: "US", explicit: false });
    expect(billingCountryCode(geo)).toBe("AU");
    expect(resolveMarket(null, null)).toEqual({ code: "INTL", explicit: false });
    expect(billingCountryCode(resolveMarket("GB", null))).toBe("GB");
    expect(resolveMarket("INTL", "AU")).toEqual({ code: "INTL", explicit: true });
  });
  test("a robots meta tag becomes the document header value", () => {
    expect(
      robotsHeaderFromHtml(
        '<html><head><meta name="robots" content="noindex, follow"></head></html>',
      ),
    ).toBe("noindex, follow");
    expect(
      robotsHeaderFromHtml('<html><head><meta name="description" content="noindex"></head></html>'),
    ).toBe(null);
  });
});
