import http from "node:http";
import https from "node:https";
import { lookup } from "node:dns/promises";
import { assertPublicHttpUrl, assertResolvedAddresses, bareHostname } from "./url-guard";

export const MAX_RESPONSE_BYTES = 1_000_000;
export const MAX_REDIRECTS = 4;
export const FETCH_TIMEOUT_MS = 8_000;
const OVERALL_TIMEOUT_MS = 12_000;

const USER_AGENT = "Mozilla/5.0 (compatible; UtopiaBrokerImporter/1.0; +https://utopia.broker)";

export type PublicPageResponse = {
  status: number;
  location: string | null;
  contentType: string | null;
  body: Uint8Array;
};

export type PublicFetchIo = {
  resolve: (hostname: string) => Promise<string[]>;
  get: (url: URL, address: string) => Promise<PublicPageResponse>;
};

function isHtml(contentType: string | null, html: string): boolean {
  if (contentType) {
    const type = contentType.toLowerCase();
    return type.includes("html") || type.includes("xml");
  }
  return /^\s*<(?:!doctype|html|head|body)\b/i.test(html);
}

function isRedirect(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

/**
 * Fetch HTML from a public URL. Every hop is checked again after DNS, and the
 * connection is pinned to an address that already passed that check.
 */
export async function followPublicHtml(
  rawUrl: string,
  io: PublicFetchIo,
): Promise<{ finalUrl: string; html: string }> {
  let current = assertPublicHttpUrl(rawUrl);
  for (let redirect = 0; ; redirect += 1) {
    const host = bareHostname(current.hostname);
    const literal = host.includes(":") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host);
    const addresses = literal ? [host] : await io.resolve(host);
    assertResolvedAddresses(addresses);
    const response = await io.get(current, addresses[0] ?? host);
    if (isRedirect(response.status)) {
      if (!response.location || redirect >= MAX_REDIRECTS) {
        throw new Error("The listing page redirected too many times.");
      }
      current = assertPublicHttpUrl(new URL(response.location, current).toString());
      continue;
    }
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`The page returned ${response.status}.`);
    }
    if (response.body.byteLength > MAX_RESPONSE_BYTES) {
      throw new Error("That page is too large to import.");
    }
    const html = new TextDecoder("utf-8", { fatal: false }).decode(response.body).slice(0, 800_000);
    if (!isHtml(response.contentType, html)) throw new Error("That URL isn't an HTML page.");
    return { finalUrl: current.toString(), html };
  }
}

function requestOnce(url: URL, address: string, signal: AbortSignal): Promise<PublicPageResponse> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    const succeed = (value: PublicPageResponse) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const hostname = bareHostname(url.hostname);
    const family = address.includes(":") ? 6 : 4;
    const options = {
      protocol: url.protocol,
      hostname,
      port: url.port ? Number(url.port) : undefined,
      path: `${url.pathname}${url.search}` || "/",
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml;q=0.9",
        "Accept-Encoding": "identity",
        Connection: "close",
      },
      autoSelectFamily: false,
      lookup: (
        _lookupHost: string,
        _options: unknown,
        callback: (err: Error | null, address: string, family: number) => void,
      ) => {
        callback(null, address, family);
      },
      servername: hostname,
      timeout: FETCH_TIMEOUT_MS,
      rejectUnauthorized: true,
    } as https.RequestOptions;
    const req = (url.protocol === "https:" ? https : http).request(options, (res) => {
      const status = res.statusCode ?? 0;
      const location = typeof res.headers.location === "string" ? res.headers.location : null;
      if (isRedirect(status)) {
        res.resume();
        succeed({ status, location, contentType: null, body: new Uint8Array() });
        return;
      }
      const advertised = Number(res.headers["content-length"] ?? 0);
      if (Number.isFinite(advertised) && advertised > MAX_RESPONSE_BYTES) {
        res.resume();
        fail(new Error("That page is too large to import."));
        return;
      }
      const chunks: Buffer[] = [];
      let received = 0;
      res.on("data", (chunk: Buffer) => {
        received += chunk.length;
        if (received > MAX_RESPONSE_BYTES) {
          req.destroy();
          fail(new Error("That page is too large to import."));
          return;
        }
        chunks.push(chunk);
      });
      res.on("end", () => {
        const contentType =
          typeof res.headers["content-type"] === "string" ? res.headers["content-type"] : null;
        succeed({ status, location, contentType, body: new Uint8Array(Buffer.concat(chunks)) });
      });
      res.on("error", () => fail(new Error("The listing page could not be reached.")));
    });
    req.on("socket", (socket) => {
      socket.on("connect", () => {
        if (socket.remoteAddress && assertSafeRemote(socket.remoteAddress)) {
          req.destroy();
          fail(new Error("This address can't be imported."));
        }
      });
    });
    req.on("timeout", () => {
      req.destroy();
      fail(new Error("The listing page took too long to respond."));
    });
    req.on("error", () => fail(new Error("The listing page could not be reached.")));
    signal.addEventListener(
      "abort",
      () => {
        req.destroy();
        fail(new Error("The listing page took too long to respond."));
      },
      { once: true },
    );
    req.end();
  });
}

function assertSafeRemote(address: string): boolean {
  try {
    assertResolvedAddresses([address]);
    return false;
  } catch {
    return true;
  }
}

export async function fetchPublicHtml(rawUrl: string): Promise<{ finalUrl: string; html: string }> {
  const signal = AbortSignal.timeout(OVERALL_TIMEOUT_MS);
  return followPublicHtml(rawUrl, {
    resolve: async (hostname) => {
      try {
        const records = await lookup(hostname, { all: true, verbatim: true });
        return records.map((record) => record.address);
      } catch {
        throw new Error("The listing page could not be reached.");
      }
    },
    get: (url, address) => requestOnce(url, address, signal),
  });
}
