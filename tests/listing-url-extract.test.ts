import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { extractListingFromHtml } from "../src/lib/listing-url-extract";
import { storedMajor } from "../src/lib/listing-url-draft";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

describe("listing URL extraction", () => {
  test("reads an Australian cafe into the shared listing fields", () => {
    const listing = extractListingFromHtml(fixture("cafe-listing.html"), "https://broker.example.com.au/cafe");
    expect(listing).toMatchObject({
      title: "Established Cafe for Sale in Sydney NSW",
      industry: "Food & Drink",
      country: "AU",
      location_city: "Sydney",
      location_state: "NSW",
      price_major: 250000,
      revenue_major: 480000,
      ebitda_major: 120000,
      employees: 6,
      established_year: 2014,
      image_url: "https://cdn.example.com/cafe.jpg",
    });
    expect(listing.warnings).toEqual([]);
    expect(storedMajor(listing.price_major, listing.country)).toBe(25_000_000);
  });

  test("reads a US retail listing from JSON-LD graph data", () => {
    const listing = extractListingFromHtml(fixture("us-retail-listing.html"), "https://listings.example/hardware");
    expect(listing).toMatchObject({
      title: "Neighborhood hardware store for sale",
      industry: "Retail",
      country: "US",
      location_city: "Austin",
      location_state: "TX",
      price_major: 750000,
      revenue_major: 1_200_000,
      employees: 12,
      established_year: 1998,
    });
    expect(storedMajor(listing.price_major, "US")).toBe(75_000_000);
  });

  test("keeps a sparse page reviewable and marks the guesses", () => {
    const listing = extractListingFromHtml(fixture("sparse-listing.html"), "https://listings.example/opportunity");
    expect(listing.title).toBe("Confidential opportunity");
    expect(listing.industry).toBe("Miscellaneous");
    expect(listing.country).toBe("AU");
    expect(listing.price_major).toBeNull();
    expect(listing.warnings.join(" ")).toContain("Country");
    expect(listing.warnings.join(" ")).toContain("Industry");
    expect(listing.warnings.join(" ")).toContain("price");
  });

  test("refuses a page with no title", () => {
    expect(() => extractListingFromHtml(fixture("untitled-listing.html"), "https://listings.example/empty")).toThrow(
      "title",
    );
  });

  test("ignores prices planted in scripts and keeps the structured price", () => {
    const listing = extractListingFromHtml(fixture("script-poison-listing.html"), "https://broker.example.com.au/real");
    expect(listing.price_major).toBe(10);
    expect(listing.revenue_major).toBe(480000);
    expect(listing.industry).toBe("Food & Drink");
    expect(listing.description).not.toContain("999999");
  });

  test("stores Indonesian prices in whole rupiah", () => {
    expect(storedMajor(1_000_000, "ID")).toBe(1_000_000);
    expect(storedMajor(null, "AU")).toBeNull();
  });
});
