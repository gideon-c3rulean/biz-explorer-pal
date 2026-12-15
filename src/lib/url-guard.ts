/** Public http(s) targets only. Blocks private, loopback, link-local and lookalikes. */

const BLOCKED_NAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata.google",
]);

export function bareHostname(hostname: string): string {
  return hostname
    .trim()
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/^\[|\]$/g, "");
}

function ipv4Parts(address: string): number[] | null {
  const parts = address.split(".");
  if (parts.length !== 4) return null;
  const numbers = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : NaN));
  if (numbers.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return null;
  return numbers;
}

function ipv4Blocked(parts: number[]): boolean {
  const a = parts[0] ?? 0;
  const b = parts[1] ?? 0;
  const c = parts[2] ?? 0;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;
  return false;
}

function expandIpv6(address: string): number[] | null {
  let value = bareHostname(address);
  if (!value.includes(":")) return null;
  const tail = value.match(/:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (tail?.[1]) {
    const parts = ipv4Parts(tail[1]);
    if (!parts) return null;
    const high = ((parts[0] ?? 0) << 8) | (parts[1] ?? 0);
    const low = ((parts[2] ?? 0) << 8) | (parts[3] ?? 0);
    value = `${value.slice(0, -tail[0].length)}:${high.toString(16)}:${low.toString(16)}`;
  }
  const halves = value.split("::");
  if (halves.length > 2) return null;
  const parseSide = (side: string) => (side ? side.split(":") : []);
  const left = parseSide(halves[0] ?? "");
  const right = halves.length === 2 ? parseSide(halves[1] ?? "") : [];
  if (halves.length === 1 && left.length !== 8) return null;
  const missing = 8 - left.length - right.length;
  if (missing < 0) return null;
  const full = [...left, ...Array.from({ length: missing }, () => "0"), ...right];
  if (full.length !== 8) return null;
  const numbers = full.map((part) =>
    /^[0-9a-f]{1,4}$/i.test(part) ? parseInt(part, 16) : Number.NaN,
  );
  if (numbers.some((part) => Number.isNaN(part))) return null;
  return numbers;
}

function ipv4FromMapped(groups: number[]): number[] | null {
  const prefix = groups.slice(0, 5).every((part) => part === 0);
  const marker = groups[5] ?? 0;
  if (!prefix || (marker !== 0 && marker !== 0xffff)) return null;
  const high = groups[6] ?? 0;
  const low = groups[7] ?? 0;
  return [(high >> 8) & 255, high & 255, (low >> 8) & 255, low & 255];
}

/** True for private, loopback, link-local, unspecified, multicast and reserved space. */
export function isBlockedAddress(address: string): boolean {
  const bare = bareHostname(address);
  const ipv4 = ipv4Parts(bare);
  if (ipv4) return ipv4Blocked(ipv4);
  const ipv6 = expandIpv6(bare);
  if (!ipv6) return false;
  const mapped = ipv4FromMapped(ipv6);
  if (mapped) return ipv4Blocked(mapped);
  const first = ipv6[0] ?? 0;
  if (first >= 0xfe80 && first <= 0xfebf) return true;
  if (first >= 0xfc00 && first <= 0xfdff) return true;
  if (first >= 0xfec0 && first <= 0xfeff) return true;
  if (first >= 0xff00) return true;
  return false;
}

function embedsBlockedAddress(hostname: string): boolean {
  const labels = bareHostname(hostname).split(".").filter(Boolean);
  for (let index = 0; index <= labels.length - 4; index += 1) {
    const candidate = labels.slice(index, index + 4).join(".");
    if (ipv4Parts(candidate) && isBlockedAddress(candidate)) return true;
  }
  return false;
}

function blockedHostname(hostname: string): boolean {
  const name = bareHostname(hostname);
  if (!name || BLOCKED_NAMES.has(name)) return true;
  if (name.endsWith(".localhost") || name.endsWith(".local") || name.endsWith(".internal"))
    return true;
  if (isBlockedAddress(name) || embedsBlockedAddress(name)) return true;
  return false;
}

function unsafeUrlText(value: string): boolean {
  if (value.includes("\\") || /\s/.test(value)) return true;
  for (let index = 0; index < value.length; index += 1) {
    if (value.charCodeAt(index) < 32) return true;
  }
  return false;
}

export function assertPublicHttpUrl(raw: string): URL {
  const value = raw.trim();
  if (!value || value.length > 2000 || unsafeUrlText(value)) {
    throw new Error("Enter a public http(s) listing URL.");
  }
  if (!/^https?:\/\//i.test(value)) throw new Error("Enter a public http(s) listing URL.");
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Enter a public http(s) listing URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Enter a public http(s) listing URL.");
  }
  if (url.username || url.password) throw new Error("Enter a public http(s) listing URL.");
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new Error("Enter a public http(s) listing URL.");
  }
  if (blockedHostname(url.hostname)) throw new Error("This address can't be imported.");
  return url;
}

/** Reject empty answers and any name that still points at a non-public address. */
export function assertResolvedAddresses(addresses: readonly string[]): void {
  if (addresses.length === 0) throw new Error("The listing page could not be reached.");
  if (addresses.some((address) => isBlockedAddress(address))) {
    throw new Error("This address can't be imported.");
  }
}
