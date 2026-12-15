import { describe, expect, test } from "bun:test";
import { followPublicHtml, MAX_RESPONSE_BYTES } from "../src/lib/listing-url-fetch";
import { assertPublicHttpUrl, assertResolvedAddresses, isBlockedAddress } from "../src/lib/url-guard";

const html = "<!DOCTYPE html><html><head><title>Listing</title></head><body>Cafe</body></html>";

function io(pages: Record<string, { status: number; location?: string; contentType?: string; body?: string }>) {
  const calls: string[] = [];
  return {
    calls,
    resolve: async (hostname: string) => {
      if (hostname === "split.example") return ["1.1.1.1", "10.0.0.1"];
      if (hostname === "private.example") return ["10.1.2.3"];
      if (hostname === "missing.example") return [];
      return ["1.1.1.1"];
    },
    get: async (url: URL) => {
      calls.push(url.href);
      const page = pages[url.href];
      if (!page) throw new Error(`unexpected ${url.href}`);
      const body = new TextEncoder().encode(page.body ?? html);
      return {
        status: page.status,
        location: page.location ?? null,
        contentType: page.contentType ?? "text/html",
        body,
      };
    },
  };
}

describe("public URL guard", () => {
  test("accepts a normal https listing URL", () => {
    expect(assertPublicHttpUrl("https://broker.example.com.au/listings/cafe").hostname).toBe("broker.example.com.au");
  });

  test("blocks non-http schemes, credentials, odd ports and private literals", () => {
    const blocked = [
      "ftp://broker.example/listing",
      "file:///etc/passwd",
      "http://user:pass@broker.example/listing",
      "http://broker.example:22/",
      "http://127.0.0.1/",
      "http://127.1/",
      "http://2130706433/",
      "http://0x7f000001/",
      "http://0177.0.0.1/",
      "http://0.0.0.0/",
      "http://10.1.2.3/",
      "http://172.16.5.4/",
      "http://192.168.1.20/",
      "http://169.254.169.254/",
      "http://100.64.0.5/",
      "http://[::1]/",
      "http://[::]/",
      "http://[fe80::1]/",
      "http://[fc00::1]/",
      "http://[fd12:3456::1]/",
      "http://[::ffff:127.0.0.1]/",
      "http://[::ffff:169.254.169.254]/",
      "http://localhost/admin",
      "http://metadata.google.internal/computeMetadata/v1/",
      "http://printer.local/",
      "http://127.0.0.1.nip.io/listing",
      "http://example.com\n@127.0.0.1/",
    ];
    for (const url of blocked) {
      expect(() => assertPublicHttpUrl(url)).toThrow();
    }
  });

  test("still allows a public address beside the private ranges", () => {
    expect(isBlockedAddress("8.8.8.8")).toBe(false);
    expect(isBlockedAddress("172.32.0.1")).toBe(false);
    expect(isBlockedAddress("1.1.1.1")).toBe(false);
    expect(() => assertPublicHttpUrl("https://8.8.8.8/listing")).not.toThrow();
  });

  test("rejects resolved private, loopback and link-local answers", () => {
    expect(() => assertResolvedAddresses(["1.1.1.1", "10.0.0.1"])).toThrow("can't be imported");
    expect(() => assertResolvedAddresses(["127.0.0.1"])).toThrow("can't be imported");
    expect(() => assertResolvedAddresses(["169.254.169.254"])).toThrow("can't be imported");
    expect(() => assertResolvedAddresses(["::1"])).toThrow("can't be imported");
    expect(() => assertResolvedAddresses(["fe80::1"])).toThrow("can't be imported");
    expect(() => assertResolvedAddresses([])).toThrow("could not be reached");
    expect(() => assertResolvedAddresses(["2001:4860:4860::8888"])).not.toThrow();
  });
});

describe("public listing fetch", () => {
  test("follows a safe redirect and returns the HTML", async () => {
    const fetcher = io({
      "https://broker.example/start": { status: 302, location: "https://cdn.example/listing" },
      "https://cdn.example/listing": { status: 200, body: html },
    });
    const page = await followPublicHtml("https://broker.example/start", fetcher);
    expect(page.finalUrl).toBe("https://cdn.example/listing");
    expect(page.html).toContain("Cafe");
    expect(fetcher.calls).toEqual(["https://broker.example/start", "https://cdn.example/listing"]);

    const relative = io({
      "https://broker.example/start": { status: 302, location: "/listing" },
      "https://broker.example/listing": { status: 200, body: html },
    });
    const followed = await followPublicHtml("https://broker.example/start", relative);
    expect(followed.finalUrl).toBe("https://broker.example/listing");
  });

  test("stops when DNS or a redirect lands on a private address", async () => {
    const fetcher = io({
      "https://broker.example/go": { status: 302, location: "http://127.0.0.1/secret" },
    });
    await expect(followPublicHtml("https://broker.example/go", fetcher)).rejects.toThrow("can't be imported");
    expect(fetcher.calls).toEqual(["https://broker.example/go"]);

    const split = io({});
    await expect(followPublicHtml("https://split.example/listing", split)).rejects.toThrow("can't be imported");
    expect(split.calls).toEqual([]);

    const loopback = io({});
    await expect(followPublicHtml("http://169.254.169.254/", loopback)).rejects.toThrow("can't be imported");
    expect(loopback.calls).toEqual([]);
  });

  test("rejects oversized and non-HTML responses", async () => {
    const huge = io({
      "https://broker.example/huge": { status: 200, body: "x".repeat(MAX_RESPONSE_BYTES + 1) },
    });
    await expect(followPublicHtml("https://broker.example/huge", huge)).rejects.toThrow("too large");

    const json = io({
      "https://broker.example/data": { status: 200, contentType: "application/json", body: "{}" },
    });
    await expect(followPublicHtml("https://broker.example/data", json)).rejects.toThrow("HTML");
  });

  test("does not open a connection for a loopback URL", async () => {
    await expect(followPublicHtml("http://127.0.0.1/", io({}))).rejects.toThrow("can't be imported");
  });
});
