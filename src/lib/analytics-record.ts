import { getProductOffer } from "./commerce-catalogue";
import { expectedStripePrice } from "./billing/catalogue-prices";

/**
 * Valuation page (landing in a parallel change): call track() with these names
 * and no props. Do not send profit, valuation amounts, names, phone numbers or
 * emails. The server rejects those props and does not store them.
 */
export const VALUATION_TRACKING_NOTE =
  'Call track("valuation_started"), track("valuation_completed") and track("lead_captured") with no props. Do not send profit, prices, names, phone numbers or emails.';

export const VALUATION_FUNNEL_EVENTS = [
  "valuation_started",
  "valuation_completed",
  "lead_captured",
] as const;

export const FUNNEL_EVENTS = [
  "visit",
  "valuation_started",
  "valuation_completed",
  "lead_captured",
  "signup_completed",
  "first_listing_created",
  "checkout_started",
  "paid",
  "free_deal_pack_used",
  "upsell_viewed",
] as const;

export type FunnelEventName = (typeof FUNNEL_EVENTS)[number];

export const CLIENT_FUNNEL_EVENTS = [
  "visit",
  "valuation_started",
  "valuation_completed",
  "lead_captured",
  "signup_completed",
  "first_listing_created",
  "free_deal_pack_used",
  "upsell_viewed",
] as const;

export type ClientFunnelEvent = (typeof CLIENT_FUNNEL_EVENTS)[number];

export const FUNNEL_ANON_COOKIE = "ub_funnel_aid";
/** Browser copy of the first landing's campaign parameters. The visit row is authoritative. */
export const FUNNEL_UTM_STORAGE_KEY = "ub_funnel_utm";
export const FUNNEL_RATE_LIMIT = { maxEvents: 30, windowMs: 10 * 60 * 1000 } as const;
/** Events that keep the first visit's campaign parameters. Later values are not written over them. */
export const FIRST_TOUCH_EVENTS = [
  "visit",
  "signup_completed",
  "first_listing_created",
  "checkout_started",
  "paid",
] as const;

const ANON_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STRIPE_EVENT_ID = /^evt_[A-Za-z0-9_]{1,80}$/;
const PRODUCT_CODE = /^[a-z0-9_-]{1,80}$/;
const LOOKUP_KEY = /^[A-Za-z0-9_.:-]{1,120}$/;
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const BLOCKED_KEY =
  /email|phone|mobile|name|address|password|token|secret|message|ipaddress|\bip\b/;
const BLOCKED_COUNTRY = new Set(["XX", "T1", "A1", "A2", "O1", "AP", "EU"]);

export type FunnelProps = Record<string, string | number | boolean | null>;

export type FunnelInsert = {
  event_name: FunnelEventName;
  anonymous_id: string | null;
  user_id: string | null;
  props: FunnelProps;
  path: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  referrer: string | null;
  country: string | null;
  stripe_event_id: string | null;
  created_at: string;
};

export type FunnelStore = {
  insert(row: FunnelInsert): Promise<"inserted" | "duplicate">;
  recentCount(anonymousId: string, sinceIso: string): Promise<number>;
  listingCount(userId: string): Promise<number>;
  firstListingExists(userId: string): Promise<boolean>;
  visitExists(anonymousId: string, day: string): Promise<boolean>;
  signupExists(anonymousId: string, accountType: string): Promise<boolean>;
  paidExists(stripeEventId: string): Promise<boolean>;
  attachUser(anonymousId: string, userId: string): Promise<void>;
  latestAnonymousId(userId: string): Promise<string | null>;
  /** Earliest visit for this browser or user. Null when the visitor has no visit yet. */
  firstTouch(anonymousId: string | null, userId: string | null): Promise<TouchUtms | null>;
};

export type RecordFunnelInput = {
  event: string;
  origin: "client" | "server" | "checkout" | "webhook";
  props?: unknown;
  anonymousId: string | null;
  userId: string | null;
  path?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  referrer?: string | null;
  country?: string | null;
  stripeEventId?: string | null;
  createdCount?: number;
  /** Server-derived paid attributes. Client props are ignored for this event. */
  paid?: PaidSignal;
  now: number;
};

export type RecordResult = {
  recorded: boolean;
  duplicate: boolean;
  reason?:
    | "allowlist"
    | "pii"
    | "props"
    | "rate_limit"
    | "unauthorized"
    | "not_first_listing"
    | "anonymous_id"
    | "duplicate";
};

export type PaidSignal = {
  stripeEventId: string;
  channel: "checkout" | "invoice";
  userId: string | null;
  product: string | null;
  countryCode: string | null;
  providerLookupKey: string | null;
};

const ORIGIN_EVENTS: Record<RecordFunnelInput["origin"], readonly string[]> = {
  client: CLIENT_FUNNEL_EVENTS,
  server: ["first_listing_created"],
  checkout: ["checkout_started"],
  webhook: ["paid"],
};

export function isFunnelEvent(value: string): value is FunnelEventName {
  return (FUNNEL_EVENTS as readonly string[]).includes(value);
}

export function isUniqueViolation(code: string | undefined): boolean {
  return code === "23505";
}

/** Missing relation should not fail Stripe. Every other paid-insert failure should, so Stripe retries. */
export function paidInsertShouldFailWebhook(code: string | undefined): boolean {
  return code !== "42P01" && code !== "42703" && code !== "PGRST204" && code !== "PGRST205";
}

export function analyticsCountry(value: string | null | undefined): string | null {
  if (!value) return null;
  const code = value.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || BLOCKED_COUNTRY.has(code)) return null;
  return code;
}

export function sanitizePath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    value.includes("?") ||
    value.includes("#") ||
    value.includes("@") ||
    value.length > 180
  ) {
    return null;
  }
  return value;
}

export function sanitizeReferrer(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 500 || value.includes("@")) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const stripped = `${url.origin}${url.pathname}`;
    return stripped.length > 300 ? stripped.slice(0, 300) : stripped;
  } catch {
    return null;
  }
}

/**
 * Campaign parameters only. Trim, keep letters, digits, ".", "_" and "-", cap the
 * length, and drop the whole value when anything else is present. A full link,
 * a query string or an email never becomes a stored prefix.
 */
export const UTM_MAX_LENGTH = 100;
const UTM_SAFE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export type TouchUtms = {
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
};

export function sanitizeUtm(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || !UTM_SAFE.test(trimmed)) return null;
  return trimmed.slice(0, UTM_MAX_LENGTH);
}

export function emptyTouch(): TouchUtms {
  return { utm_source: null, utm_medium: null, utm_campaign: null };
}

export function sanitizeTouch(touch: TouchUtms): TouchUtms {
  return {
    utm_source: sanitizeUtm(touch.utm_source),
    utm_medium: sanitizeUtm(touch.utm_medium),
    utm_campaign: sanitizeUtm(touch.utm_campaign),
  };
}

/** Read the three campaign parameters from a landing query string. Nothing else is kept. */
export function parseUtmSearch(search: string): TouchUtms {
  const query = search.startsWith("?") ? search.slice(1) : search;
  const params = new URLSearchParams(query);
  return sanitizeTouch({
    utm_source: params.get("utm_source"),
    utm_medium: params.get("utm_medium"),
    utm_campaign: params.get("utm_campaign"),
  });
}

/**
 * First landing wins. `stored` is the raw browser value from an earlier visit;
 * a later query string is ignored. Corrupt storage is replaced from the current landing.
 */
export function rememberFirstTouch(
  stored: string | null,
  search: string,
): { touch: TouchUtms; persist: boolean } {
  if (stored !== null) {
    try {
      const parsed: unknown = JSON.parse(stored);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const record = parsed as Record<string, unknown>;
        return {
          touch: sanitizeTouch({
            utm_source: typeof record.utm_source === "string" ? record.utm_source : null,
            utm_medium: typeof record.utm_medium === "string" ? record.utm_medium : null,
            utm_campaign: typeof record.utm_campaign === "string" ? record.utm_campaign : null,
          }),
          persist: false,
        };
      }
    } catch {
      /* Replace a corrupt value with this landing. */
    }
  }
  return { touch: parseUtmSearch(search), persist: true };
}

/** Sanitised campaign parameters safe to put on a Checkout Session. Empty fields are omitted. */
export function stripeTouchMetadata(touch: TouchUtms | null | undefined): Record<string, string> {
  const clean = sanitizeTouch(touch ?? emptyTouch());
  const metadata: Record<string, string> = {};
  if (clean.utm_source) metadata.utm_source = clean.utm_source;
  if (clean.utm_medium) metadata.utm_medium = clean.utm_medium;
  if (clean.utm_campaign) metadata.utm_campaign = clean.utm_campaign;
  return metadata;
}

/** Checkout Session or Subscription metadata captured when checkout started. Unsafe values are dropped. */
export function touchFromStripeMetadata(metadata: unknown): TouchUtms {
  const record =
    metadata && typeof metadata === "object" && !Array.isArray(metadata)
      ? (metadata as Record<string, unknown>)
      : {};
  return sanitizeTouch({
    utm_source: typeof record.utm_source === "string" ? record.utm_source : null,
    utm_medium: typeof record.utm_medium === "string" ? record.utm_medium : null,
    utm_campaign: typeof record.utm_campaign === "string" ? record.utm_campaign : null,
  });
}

export function checkoutStartedProps(
  product: string,
  countryCode: string,
): { product: string; lookup_key: string } | null {
  const offer = getProductOffer(product);
  if (!offer || !/^[A-Z]{2}$/.test(countryCode)) return null;
  return { product: offer.code, lookup_key: expectedStripePrice(offer, countryCode).lookup_key };
}

export function paidLookupKey(
  product: string | null,
  countryCode: string | null,
  providerLookupKey: string | null,
): string | null {
  if (providerLookupKey && LOOKUP_KEY.test(providerLookupKey)) return providerLookupKey;
  if (!product || !countryCode) return null;
  return checkoutStartedProps(product, countryCode)?.lookup_key ?? null;
}

export function checkoutPaidSignal(input: {
  type: string;
  paymentStatus: string | null;
  stripeEventId: string;
  userId: string | null;
  product: string | null;
  countryCode: string | null;
}): PaidSignal | null {
  if (
    input.type !== "checkout.session.completed" &&
    input.type !== "checkout.session.async_payment_succeeded"
  ) {
    return null;
  }
  if (input.paymentStatus !== "paid") return null;
  return paidSignal("checkout", input);
}

export function invoicePaidSignal(input: {
  type: string;
  stripeEventId: string;
  userId: string | null;
  product: string | null;
  countryCode: string | null;
  providerLookupKey: string | null;
}): PaidSignal | null {
  if (input.type !== "invoice.paid") return null;
  return paidSignal("invoice", input);
}

function paidSignal(
  channel: "checkout" | "invoice",
  input: {
    stripeEventId: string;
    userId: string | null;
    product: string | null;
    countryCode: string | null;
    providerLookupKey?: string | null;
  },
): PaidSignal | null {
  if (!STRIPE_EVENT_ID.test(input.stripeEventId)) return null;
  const product = input.product && PRODUCT_CODE.test(input.product) ? input.product : null;
  return {
    stripeEventId: input.stripeEventId,
    channel,
    userId: input.userId && USER_ID.test(input.userId) ? input.userId : null,
    product,
    countryCode: analyticsCountry(input.countryCode),
    providerLookupKey:
      input.providerLookupKey && LOOKUP_KEY.test(input.providerLookupKey)
        ? input.providerLookupKey
        : null,
  };
}

export async function recordFunnelEvent(
  input: RecordFunnelInput,
  store: FunnelStore,
): Promise<RecordResult> {
  if (!ORIGIN_EVENTS[input.origin].includes(input.event) || !isFunnelEvent(input.event)) {
    return { recorded: false, duplicate: false, reason: "allowlist" };
  }
  const event = input.event;
  const anonymousId =
    input.anonymousId && ANON_ID.test(input.anonymousId) ? input.anonymousId : null;
  const userId = input.userId && USER_ID.test(input.userId) ? input.userId : null;
  if (input.origin === "client" && !anonymousId) {
    return { recorded: false, duplicate: false, reason: "anonymous_id" };
  }
  if ((input.origin === "checkout" || event === "first_listing_created") && !userId) {
    return { recorded: false, duplicate: false, reason: "unauthorized" };
  }

  const parsed =
    event === "paid" ? paidProps(input.paid) : parseProps(event, input.origin, input.props);
  if (!parsed.ok) return { recorded: false, duplicate: false, reason: parsed.reason };

  let props = parsed.props;
  if (event === "checkout_started") {
    const built = checkoutStartedProps(String(props.product), String(input.country ?? ""));
    if (!built) return { recorded: false, duplicate: false, reason: "props" };
    props = built;
  }

  const stripeEventId =
    event === "paid" && input.paid && STRIPE_EVENT_ID.test(input.paid.stripeEventId)
      ? input.paid.stripeEventId
      : null;
  if (event === "paid" && !stripeEventId) {
    return { recorded: false, duplicate: false, reason: "props" };
  }

  if (event === "first_listing_created" && userId) {
    const created = input.origin === "client" ? 1 : (input.createdCount ?? 0);
    if (!Number.isInteger(created) || created < 1 || created > 500) {
      return { recorded: false, duplicate: false, reason: "not_first_listing" };
    }
    const total = await store.listingCount(userId);
    if (total !== created)
      return { recorded: false, duplicate: false, reason: "not_first_listing" };
    if (await store.firstListingExists(userId)) {
      return { recorded: false, duplicate: true, reason: "duplicate" };
    }
    if (input.origin === "client") props = { channel: "draft" };
  }

  if (
    event === "visit" &&
    anonymousId &&
    (await store.visitExists(anonymousId, utcDay(input.now)))
  ) {
    await linkUser(store, anonymousId, userId);
    return { recorded: false, duplicate: true, reason: "duplicate" };
  }
  if (event === "signup_completed" && anonymousId) {
    const accountType = String(props.account_type);
    if (await store.signupExists(anonymousId, accountType)) {
      await linkUser(store, anonymousId, userId);
      return { recorded: false, duplicate: true, reason: "duplicate" };
    }
  }
  if (event === "paid" && stripeEventId && (await store.paidExists(stripeEventId))) {
    await linkUser(store, anonymousId, userId);
    return { recorded: false, duplicate: true, reason: "duplicate" };
  }

  if (input.origin === "client" && anonymousId) {
    const since = new Date(input.now - FUNNEL_RATE_LIMIT.windowMs).toISOString();
    const recent = await store.recentCount(anonymousId, since);
    if (recent >= FUNNEL_RATE_LIMIT.maxEvents) {
      return { recorded: false, duplicate: false, reason: "rate_limit" };
    }
  }

  const touch = await resolveStoredTouch(event, anonymousId, userId, input, store);
  const row: FunnelInsert = {
    event_name: event,
    anonymous_id: anonymousId,
    user_id: userId,
    props,
    path: sanitizePath(input.path),
    utm_source: touch.utm_source,
    utm_medium: touch.utm_medium,
    utm_campaign: touch.utm_campaign,
    referrer: sanitizeReferrer(input.referrer),
    country: analyticsCountry(input.country),
    stripe_event_id: stripeEventId,
    created_at: new Date(input.now).toISOString(),
  };
  const inserted = await store.insert(row);
  await linkUser(store, anonymousId, userId);
  if (inserted === "duplicate") return { recorded: false, duplicate: true, reason: "duplicate" };
  return { recorded: true, duplicate: false };
}

async function linkUser(store: FunnelStore, anonymousId: string | null, userId: string | null) {
  if (anonymousId && userId) await store.attachUser(anonymousId, userId);
}

function incomingTouch(input: RecordFunnelInput): TouchUtms {
  return sanitizeTouch({
    utm_source: input.utmSource ?? null,
    utm_medium: input.utmMedium ?? null,
    utm_campaign: input.utmCampaign ?? null,
  });
}

/**
 * The first visit's stored parameters win. A later landing, signup or webhook
 * hint is used only when this visitor has no visit row yet.
 */
async function resolveStoredTouch(
  event: FunnelEventName,
  anonymousId: string | null,
  userId: string | null,
  input: RecordFunnelInput,
  store: FunnelStore,
): Promise<TouchUtms> {
  const incoming = incomingTouch(input);
  if (!(FIRST_TOUCH_EVENTS as readonly string[]).includes(event)) return incoming;
  const prior = await store.firstTouch(anonymousId, userId);
  return prior ? sanitizeTouch(prior) : incoming;
}

function utcDay(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

type ParseResult = { ok: true; props: FunnelProps } | { ok: false; reason: "pii" | "props" };

function parseProps(
  event: FunnelEventName,
  origin: RecordFunnelInput["origin"],
  value: unknown,
): ParseResult {
  if (value == null) value = {};
  if (typeof value !== "object" || Array.isArray(value)) return { ok: false, reason: "props" };
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > 6) return { ok: false, reason: "props" };
  for (const [key, entry] of entries) {
    if (BLOCKED_KEY.test(key.toLowerCase().replace(/[^a-z]/g, " "))) {
      return { ok: false, reason: "pii" };
    }
    if (typeof entry === "string" && EMAIL.test(entry)) return { ok: false, reason: "pii" };
    if (entry !== null && !["string", "number", "boolean"].includes(typeof entry)) {
      return { ok: false, reason: "props" };
    }
    if (typeof entry === "number" && !Number.isFinite(entry)) return { ok: false, reason: "props" };
    if (typeof entry === "string" && entry.length > 120) return { ok: false, reason: "props" };
  }
  const props = Object.fromEntries(entries) as FunnelProps;
  if (JSON.stringify(props).length > 500) return { ok: false, reason: "props" };

  if (event === "signup_completed") {
    if (props.account_type !== "broker" && props.account_type !== "private_seller") {
      return { ok: false, reason: "props" };
    }
    if (Object.keys(props).length !== 1) return { ok: false, reason: "props" };
  } else if (event === "first_listing_created") {
    if (!["draft", "import", "explee"].includes(String(props.channel))) {
      return { ok: false, reason: "props" };
    }
    if (Object.keys(props).length !== 1) return { ok: false, reason: "props" };
  } else if (event === "checkout_started") {
    if (typeof props.product !== "string" || !PRODUCT_CODE.test(props.product)) {
      return { ok: false, reason: "props" };
    }
    if (Object.keys(props).some((key) => key !== "product")) return { ok: false, reason: "props" };
  } else if (event === "free_deal_pack_used" || event === "upsell_viewed") {
    const placement = props.placement;
    const allowed =
      event === "free_deal_pack_used"
        ? placement === "deal_desk"
        : placement === "deal_desk" || placement === "dashboard";
    if (!allowed || Object.keys(props).length !== 1) return { ok: false, reason: "props" };
  } else if (origin === "client" && Object.keys(props).length > 0) {
    return { ok: false, reason: "props" };
  }
  return { ok: true, props };
}

function paidProps(signal: PaidSignal | undefined): ParseResult {
  if (!signal || (signal.channel !== "checkout" && signal.channel !== "invoice")) {
    return { ok: false, reason: "props" };
  }
  return {
    ok: true,
    props: {
      channel: signal.channel,
      product: signal.product,
      lookup_key: paidLookupKey(signal.product, signal.countryCode, signal.providerLookupKey),
    },
  };
}
