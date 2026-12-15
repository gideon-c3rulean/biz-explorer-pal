/**
 * Owner inbox alerts for a new account, the first listing, a Deal Pack and
 * checkout. Delivery is server-side. This module does not read a password, a
 * session token or an API key. User-supplied text is escaped before it is
 * placed in HTML. A missed alert must not fail the action that triggered it.
 */

export const DEFAULT_OWNER_ALERT_EMAIL = "hello@utopiacapfin.com";
export const OWNER_ALERT_HOURLY_CAP = 20;
export const OWNER_ALERT_WINDOW_MS = 60 * 60 * 1000;
export const OWNER_ALERT_TIMEOUT_MS = 4_000;
export const OWNER_ALERT_FRESH_MS = 30 * 60 * 1000;

export const OWNER_ALERT_EVENTS = [
  "signup",
  "first_listing",
  "deal_pack",
  "checkout_started",
] as const;

export type OwnerAlertEvent = (typeof OWNER_ALERT_EVENTS)[number];
export type AccountTypeLabel = "broker" | "owner" | "buyer" | "unknown";

export type OwnerAlertInput =
  | {
      event: "signup";
      userId: string;
      accountType: string;
      country: string | null;
      email: string | null;
    }
  | { event: "first_listing"; listingId: string; title: string }
  | { event: "deal_pack"; listingId: string; billing: "free_credit" | "paid" }
  | {
      event: "checkout_started";
      sessionId: string;
      productCode: string;
      productName: string;
      amountMinor: number | null;
      currency: string | null;
    };

export type BuiltOwnerAlert = {
  eventType: OwnerAlertEvent;
  entityKey: string;
  subject: string;
  text: string;
  html: string;
};

export type OwnerAlertMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export type OwnerAlertSendResult =
  | { delivered: true; id: string }
  | { delivered: false; reason: string };

export type OwnerAlertStore = {
  claim(eventType: string, entityKey: string): Promise<"claimed" | "duplicate">;
  countSince(eventType: string, sinceIso: string): Promise<number>;
};

export type OwnerAlertResult = {
  outcome:
    | "sent"
    | "duplicate"
    | "capped"
    | "capped_summary"
    | "skipped"
    | "failed"
    | "not_configured"
    | "timed_out";
};

export type DeliverOwnerAlertDeps = {
  store: OwnerAlertStore;
  send: (message: OwnerAlertMessage) => Promise<OwnerAlertSendResult>;
  now?: Date;
  recipient?: string;
  cap?: number;
  timeoutMs?: number;
};

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SESSION_ID = /^cs_[A-Za-z0-9_]{8,100}$/;
const PRODUCT_CODE = /^[a-z0-9_-]{1,80}$/;
const PRODUCT_NAME = /^[\w .,&'+()-]{1,80}$/;
const RECIPIENT = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const EMAIL = /^([^@\s]+)@([a-z0-9.-]+\.[a-z]{2,})$/i;

const EVENT_LABEL: Record<OwnerAlertEvent, string> = {
  signup: "Signup",
  first_listing: "First listing",
  deal_pack: "Deal Pack",
  checkout_started: "Checkout",
};

export function ownerAlertRecipient(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.OWNER_ALERT_EMAIL?.trim() ?? "";
  if (!raw || raw.length > 254 || /[\s]/.test(raw) || !RECIPIENT.test(raw)) {
    return DEFAULT_OWNER_ALERT_EMAIL;
  }
  return raw;
}

/** First character of the local part, then the domain. Null when it is not a single address. */
export function maskEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const trimmed = email.trim().toLowerCase();
  if (trimmed.length > 254 || /[\s]/.test(trimmed)) return null;
  const match = EMAIL.exec(trimmed);
  if (!match) return null;
  const domain = match[2];
  if (
    !/^[a-z0-9.-]+$/.test(domain) ||
    domain.startsWith(".") ||
    domain.endsWith(".") ||
    domain.includes("..")
  ) {
    return null;
  }
  return `${match[1].slice(0, 1)}***@${domain}`;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function oneLine(value: string, max = 180): string {
  return value
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Private seller accounts are reported as owner, matching broker / owner / buyer. */
export function accountTypeLabel(value: string | null | undefined): AccountTypeLabel {
  const normalised = (value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (normalised === "broker") return "broker";
  if (normalised === "buyer") return "buyer";
  if (normalised === "private_seller" || normalised === "owner" || normalised === "seller") {
    return "owner";
  }
  return "unknown";
}

export function countryCodeLabel(value: string | null | undefined): string {
  const code = (value ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : "unknown";
}

export function formatAlertAmount(minor: number, currency: string): string | null {
  if (!Number.isSafeInteger(minor) || minor < 0 || minor > 100_000_000) return null;
  if (!/^[A-Z]{3}$/.test(currency)) return null;
  const dollars = Math.floor(minor / 100);
  const cents = String(minor % 100).padStart(2, "0");
  const grouped = String(dollars).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${currency} ${grouped}.${cents}`;
}

export function isFirstListingBatch(total: number, createdCount: number): boolean {
  return (
    Number.isInteger(total) &&
    Number.isInteger(createdCount) &&
    createdCount >= 1 &&
    createdCount <= 500 &&
    total === createdCount
  );
}

export function isRecentTimestamp(
  createdAt: string,
  now: number,
  windowMs = OWNER_ALERT_FRESH_MS,
): boolean {
  const created = Date.parse(createdAt);
  if (!Number.isFinite(created)) return false;
  if (created > now + 5_000) return false;
  return now - created <= windowMs;
}

export function buildOwnerAlert(input: OwnerAlertInput): BuiltOwnerAlert | null {
  if (input.event === "signup") return buildSignup(input);
  if (input.event === "first_listing") return buildFirstListing(input);
  if (input.event === "deal_pack") return buildDealPack(input);
  return buildCheckout(input);
}

/** Returns once the task finishes, fails, or the timeout elapses. A hang does not reject. */
export async function runOwnerAlert(task: () => Promise<void>, timeoutMs: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      task().catch((error: unknown) => {
        console.error("Owner alert failed.", {
          name: error instanceof Error ? error.name : "Error",
        });
      }),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function deliverOwnerAlert(
  input: OwnerAlertInput,
  deps: DeliverOwnerAlertDeps,
): Promise<OwnerAlertResult> {
  const timeoutMs = deps.timeoutMs ?? OWNER_ALERT_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      deliverNow(input, deps).catch((error: unknown) => {
        console.error("Owner alert failed.", {
          name: error instanceof Error ? error.name : "Error",
        });
        return { outcome: "failed" as const };
      }),
      new Promise<OwnerAlertResult>((resolve) => {
        timer = setTimeout(() => resolve({ outcome: "timed_out" }), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function deliverNow(
  input: OwnerAlertInput,
  deps: DeliverOwnerAlertDeps,
): Promise<OwnerAlertResult> {
  const built = buildOwnerAlert(input);
  if (!built) return { outcome: "skipped" };
  const claim = await deps.store.claim(built.eventType, built.entityKey);
  if (claim === "duplicate") return { outcome: "duplicate" };

  const now = deps.now ?? new Date();
  const cap = deps.cap ?? OWNER_ALERT_HOURLY_CAP;
  const sinceIso = new Date(now.getTime() - OWNER_ALERT_WINDOW_MS).toISOString();
  let recent: number;
  try {
    recent = await deps.store.countSince(built.eventType, sinceIso);
  } catch (error) {
    console.error("Owner alert rate cap could not be checked.", {
      event: built.eventType,
      name: error instanceof Error ? error.name : "Error",
    });
    return { outcome: "failed" };
  }

  const recipient = deps.recipient ?? ownerAlertRecipient();
  if (recent > cap) {
    const hourKey = now.toISOString().slice(0, 13);
    const capClaim = await deps.store.claim(`${built.eventType}_cap`, hourKey);
    if (capClaim === "duplicate") return { outcome: "capped" };
    const summary = summaryMessage(built.eventType, cap);
    const result = await deps.send({ ...summary, to: recipient });
    if (!result.delivered) {
      return { outcome: result.reason === "not_configured" ? "not_configured" : "failed" };
    }
    return { outcome: "capped_summary" };
  }

  const result = await deps.send({
    to: recipient,
    subject: built.subject,
    text: built.text,
    html: built.html,
  });
  if (!result.delivered) {
    return { outcome: result.reason === "not_configured" ? "not_configured" : "failed" };
  }
  return { outcome: "sent" };
}

function buildSignup(
  input: Extract<OwnerAlertInput, { event: "signup" }>,
): BuiltOwnerAlert | null {
  const userId = normaliseUuid(input.userId);
  if (!userId) return null;
  const accountType = accountTypeLabel(input.accountType);
  const country = countryCodeLabel(input.country);
  const masked = maskEmail(input.email);
  return message("signup", userId, `New signup (${accountType}, ${country})`, [
    "A new Utopia.Broker account was created.",
  ], [
    ["Account type", accountType],
    ["Country", country],
    ["Email", masked ?? "not available"],
    ["User id", userId],
  ]);
}

function buildFirstListing(
  input: Extract<OwnerAlertInput, { event: "first_listing" }>,
): BuiltOwnerAlert | null {
  const listingId = normaliseUuid(input.listingId);
  if (!listingId) return null;
  const title = oneLine(input.title, 180) || "Untitled listing";
  return message("first_listing", listingId, "First listing created", [
    "An account created its first listing.",
  ], [
    ["Title", title],
    ["Listing id", listingId],
  ]);
}

function buildDealPack(
  input: Extract<OwnerAlertInput, { event: "deal_pack" }>,
): BuiltOwnerAlert | null {
  const listingId = normaliseUuid(input.listingId);
  if (!listingId) return null;
  if (input.billing !== "free_credit" && input.billing !== "paid") return null;
  const charge = input.billing === "free_credit" ? "free credit" : "paid";
  return message("deal_pack", listingId, `Deal Pack generated (${charge})`, [
    "A Deal Pack was generated.",
  ], [
    ["Listing id", listingId],
    ["Charge", charge],
  ]);
}

function buildCheckout(
  input: Extract<OwnerAlertInput, { event: "checkout_started" }>,
): BuiltOwnerAlert | null {
  if (!SESSION_ID.test(input.sessionId)) return null;
  const productName = safeProductName(input.productName);
  const productCode = PRODUCT_CODE.test(input.productCode) ? input.productCode : "unknown";
  const amount =
    input.amountMinor == null || input.currency == null
      ? null
      : formatAlertAmount(input.amountMinor, input.currency);
  return message(
    "checkout_started",
    input.sessionId,
    `Checkout started (${productName})`,
    ["A checkout was started."],
    [
      ["Product", productName],
      ["Product code", productCode],
      ["Amount", amount ?? "not known"],
      ["Checkout id", input.sessionId],
    ],
  );
}

function message(
  eventType: OwnerAlertEvent,
  entityKey: string,
  subject: string,
  paragraphs: string[],
  rows: [string, string][],
): BuiltOwnerAlert {
  const safeRows = rows.map(([label, value]) => [label, oneLine(value, 180)] as [string, string]);
  const text = [...paragraphs, "", ...safeRows.map(([label, value]) => `${label}: ${value}`)].join(
    "\n",
  );
  const items = safeRows
    .map(([label, value]) => `<li>${escapeHtml(label)}: ${escapeHtml(value)}</li>`)
    .join("");
  const body = paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("");
  return {
    eventType,
    entityKey,
    subject: oneLine(subject, 120),
    text,
    html: `<!DOCTYPE html><html lang="en-AU"><body>${body}<ul>${items}</ul></body></html>`,
  };
}

function summaryMessage(eventType: OwnerAlertEvent, cap: number): Omit<OwnerAlertMessage, "to"> {
  const label = EVENT_LABEL[eventType];
  const line = `${label} alerts reached the cap of ${cap} in the last hour. Further ${label.toLowerCase()} alerts this hour are recorded and are not emailed individually.`;
  return {
    subject: `${label} alerts capped`,
    text: line,
    html: `<!DOCTYPE html><html lang="en-AU"><body><p>${escapeHtml(line)}</p></body></html>`,
  };
}

function safeProductName(value: string): string {
  const cleaned = oneLine(value, 80);
  return PRODUCT_NAME.test(cleaned) ? cleaned : "Unknown product";
}

function normaliseUuid(value: string): string | null {
  return UUID.test(value) ? value.toLowerCase() : null;
}
