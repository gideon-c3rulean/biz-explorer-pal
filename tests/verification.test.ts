import { describe, test, expect } from "bun:test";
import {
  isFirmWebsiteUrl,
  isLinkedInCompanyUrl,
  isLinkedInProfileUrl,
  verificationReviewSchema,
  verificationSubmissionSchema,
} from "../src/lib/verification";

const COMPANY = "https://www.linkedin.com/company/harbour-co";

describe("brokerage LinkedIn verification rules", () => {
  test("accepts a LinkedIn company page and ignores tracking query strings", () => {
    expect(isLinkedInCompanyUrl(COMPANY)).toBe(true);
    expect(isLinkedInCompanyUrl("https://linkedin.com/company/harbour-co?viewAs=All")).toBe(true);
  });

  test("rejects personal profiles, other sites and blank addresses", () => {
    expect(isLinkedInCompanyUrl("https://www.linkedin.com/in/jane-doe")).toBe(false);
    expect(isLinkedInCompanyUrl("https://example.com/company/harbour-co")).toBe(false);
    expect(isLinkedInCompanyUrl("")).toBe(false);
  });

  test("a submission without a real company page cannot be parsed", () => {
    expect(
      verificationSubmissionSchema.safeParse({
        firm_name: "Harbour & Co",
        linkedin_company_url: "https://twitter.com/harbour",
      }).success,
    ).toBe(false);
  });

  test("a firm cannot carry its own verification outcome into the payload", () => {
    const parsed = verificationSubmissionSchema.safeParse({
      firm_name: "Harbour & Co",
      linkedin_company_url: COMPANY,
      status: "approved",
    });
    expect(parsed.success).toBe(true);
    expect("status" in (parsed.data ?? {})).toBe(false);
  });

  test("optional fields stay optional", () => {
    const parsed = verificationSubmissionSchema.safeParse({
      firm_name: "Harbour & Co",
      linkedin_company_url: COMPANY,
    });
    expect(parsed.success).toBe(true);
  });

  test("only an approved or rejected decision can be recorded", () => {
    const id = "00000000-0000-0000-0000-000000000000";
    expect(verificationReviewSchema.safeParse({ id, status: "approved" }).success).toBe(true);
    expect(verificationReviewSchema.safeParse({ id, status: "pending" }).success).toBe(false);
  });

  test("profile and website addresses are validated", () => {
    expect(isLinkedInProfileUrl("https://www.linkedin.com/in/jane-doe")).toBe(true);
    expect(isLinkedInProfileUrl(COMPANY)).toBe(false);
    expect(isFirmWebsiteUrl("https://harbourco.com")).toBe(true);
    expect(isFirmWebsiteUrl("harbourco")).toBe(false);
  });
});
