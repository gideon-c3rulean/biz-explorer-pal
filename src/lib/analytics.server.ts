import { getCookie, getRequest, getRequestHeader, setCookie } from "@tanstack/react-start/server";
import type { Database } from "@/integrations/supabase/types";
import {
  FUNNEL_ANON_COOKIE,
  analyticsCountry,
  isUniqueViolation,
  paidInsertShouldFailWebhook,
  recordFunnelEvent,
  sanitizePath,
  stripeTouchMetadata,
  type FunnelInsert,
  type FunnelStore,
  type PaidSignal,
  type TouchUtms,
} from "./analytics-record";

const ANON_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type ClientFunnelInput = {
  event: string;
  props?: unknown;
  path?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  referrer?: string;
};

function funnelFailure(code: string | undefined): never {
  const error = new Error("Funnel event was not saved") as Error & { code?: string };
  error.code = code;
  throw error;
}

async function adminClient() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

function cookieSecure(): boolean {
  try {
    const url = getRequest()?.url;
    if (url) return new URL(url).protocol === "https:";
  } catch {
    /* use the environment below */
  }
  return process.env.NODE_ENV === "production";
}

function readOrSetAnonymousId(): string {
  const existing = getCookie(FUNNEL_ANON_COOKIE);
  if (existing && ANON_ID.test(existing)) return existing;
  const id = crypto.randomUUID();
  setCookie(FUNNEL_ANON_COOKIE, id, {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
  });
  return id;
}

function requestCountry(): string | null {
  try {
    return analyticsCountry(
      getRequestHeader("cf-ipcountry") ||
        getRequestHeader("x-vercel-ip-country") ||
        getRequestHeader("cloudfront-viewer-country"),
    );
  } catch {
    return null;
  }
}

function requestPath(): string | null {
  try {
    const url = getRequest()?.url;
    return url ? sanitizePath(new URL(url).pathname) : null;
  } catch {
    return null;
  }
}

async function signedInUserId(): Promise<string | null> {
  try {
    const header = getRequest()?.headers.get("authorization");
    if (!header?.startsWith("Bearer ")) return null;
    const token = header.slice("Bearer ".length);
    if (token.split(".").length !== 3) return null;
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return null;
    const { createClient } = await import("@supabase/supabase-js");
    const supabase = createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data, error } = await supabase.auth.getClaims(token);
    const sub = data?.claims?.sub;
    if (error || typeof sub !== "string" || !USER_ID.test(sub)) return null;
    return sub;
  } catch {
    return null;
  }
}

function dayRange(day: string): { start: string; end: string } {
  const start = `${day}T00:00:00.000Z`;
  return { start, end: new Date(Date.parse(start) + 86_400_000).toISOString() };
}

function createStore(db: Awaited<ReturnType<typeof adminClient>>): FunnelStore {
  return {
    async insert(row: FunnelInsert) {
      const { error } = await db.from("funnel_events").insert({
        event_name: row.event_name,
        anonymous_id: row.anonymous_id,
        user_id: row.user_id,
        props: row.props,
        path: row.path,
        utm_source: row.utm_source,
        utm_medium: row.utm_medium,
        utm_campaign: row.utm_campaign,
        referrer: row.referrer,
        country: row.country,
        stripe_event_id: row.stripe_event_id,
        created_at: row.created_at,
      });
      if (!error) return "inserted";
      if (isUniqueViolation(error.code)) return "duplicate";
      funnelFailure(error.code);
    },
    async recentCount(anonymousId, sinceIso) {
      const { count, error } = await db
        .from("funnel_events")
        .select("id", { count: "exact", head: true })
        .eq("anonymous_id", anonymousId)
        .gte("created_at", sinceIso);
      if (error) funnelFailure(error.code);
      return count ?? 0;
    },
    async listingCount(userId) {
      const { count, error } = await db
        .from("listings")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", userId);
      if (error) funnelFailure(error.code);
      return count ?? 0;
    },
    async firstListingExists(userId) {
      const { data, error } = await db
        .from("funnel_events")
        .select("id")
        .eq("user_id", userId)
        .eq("event_name", "first_listing_created")
        .limit(1);
      if (error) funnelFailure(error.code);
      return (data?.length ?? 0) > 0;
    },
    async visitExists(anonymousId, day) {
      const range = dayRange(day);
      const { data, error } = await db
        .from("funnel_events")
        .select("id")
        .eq("anonymous_id", anonymousId)
        .eq("event_name", "visit")
        .gte("created_at", range.start)
        .lt("created_at", range.end)
        .limit(1);
      if (error) funnelFailure(error.code);
      return (data?.length ?? 0) > 0;
    },
    async signupExists(anonymousId, accountType) {
      const { data, error } = await db
        .from("funnel_events")
        .select("id")
        .eq("anonymous_id", anonymousId)
        .eq("event_name", "signup_completed")
        .contains("props", { account_type: accountType })
        .limit(1);
      if (error) funnelFailure(error.code);
      return (data?.length ?? 0) > 0;
    },
    async paidExists(stripeEventId) {
      const { data, error } = await db
        .from("funnel_events")
        .select("id")
        .eq("stripe_event_id", stripeEventId)
        .limit(1);
      if (error) funnelFailure(error.code);
      return (data?.length ?? 0) > 0;
    },
    async attachUser(anonymousId, userId) {
      const { error } = await db
        .from("funnel_events")
        .update({ user_id: userId })
        .eq("anonymous_id", anonymousId)
        .is("user_id", null);
      if (error) funnelFailure(error.code);
    },
    async latestAnonymousId(userId) {
      const { data, error } = await db
        .from("funnel_events")
        .select("anonymous_id")
        .eq("user_id", userId)
        .not("anonymous_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) funnelFailure(error.code);
      const id = data?.[0]?.anonymous_id;
      return typeof id === "string" ? id : null;
    },
    async firstTouch(anonymousId, userId) {
      const clauses: string[] = [];
      if (anonymousId) clauses.push(`anonymous_id.eq.${anonymousId}`);
      if (userId) clauses.push(`user_id.eq.${userId}`);
      if (clauses.length === 0) return null;
      const { data, error } = await db
        .from("funnel_events")
        .select("utm_source, utm_medium, utm_campaign")
        .eq("event_name", "visit")
        .or(clauses.join(","))
        .order("created_at", { ascending: true })
        .limit(1);
      if (error) funnelFailure(error.code);
      const row = data?.[0];
      if (!row) return null;
      return {
        utm_source: row.utm_source,
        utm_medium: row.utm_medium,
        utm_campaign: row.utm_campaign,
      };
    },
  };
}

/** Campaign parameters already stored for this visitor. Checkout still proceeds when this lookup fails. */
export async function checkoutTouchMetadata(userId: string): Promise<Record<string, string>> {
  try {
    let anonymousId: string | null = null;
    try {
      const existing = getCookie(FUNNEL_ANON_COOKIE);
      anonymousId = existing && ANON_ID.test(existing) ? existing : null;
    } catch {
      anonymousId = null;
    }
    const prior = await createStore(await adminClient()).firstTouch(
      anonymousId,
      USER_ID.test(userId) ? userId : null,
    );
    return stripeTouchMetadata(prior);
  } catch {
    return {};
  }
}

export async function recordClientEvent(data: ClientFunnelInput): Promise<{ recorded: boolean }> {
  const userId = await signedInUserId();
  const anonymousId = readOrSetAnonymousId();
  const result = await recordFunnelEvent(
    {
      event: data.event,
      origin: "client",
      props: data.props ?? {},
      anonymousId,
      userId,
      path: data.path ?? null,
      utmSource: data.utm_source ?? null,
      utmMedium: data.utm_medium ?? null,
      utmCampaign: data.utm_campaign ?? null,
      referrer: data.referrer ?? null,
      country: requestCountry(),
      now: Date.now(),
    },
    createStore(await adminClient()),
  );
  return { recorded: result.recorded };
}

export async function attachAnonymousUser(userId: string): Promise<{ attached: boolean }> {
  const anonymousId = getCookie(FUNNEL_ANON_COOKIE);
  if (!anonymousId || !ANON_ID.test(anonymousId) || !USER_ID.test(userId))
    return { attached: false };
  await createStore(await adminClient()).attachUser(anonymousId, userId);
  return { attached: true };
}

export async function recordCheckoutStarted(
  userId: string,
  product: string,
  countryCode: string,
): Promise<void> {
  try {
    await recordFunnelEvent(
      {
        event: "checkout_started",
        origin: "checkout",
        props: { product },
        anonymousId: readOrSetAnonymousId(),
        userId,
        path: requestPath(),
        country: countryCode,
        now: Date.now(),
      },
      createStore(await adminClient()),
    );
  } catch {
    console.error("Funnel checkout_started was not recorded");
  }
}

export async function recordFirstListing(
  userId: string,
  createdCount: number,
  channel: "import" | "explee",
): Promise<void> {
  try {
    await recordFunnelEvent(
      {
        event: "first_listing_created",
        origin: "server",
        props: { channel },
        anonymousId: readOrSetAnonymousId(),
        userId,
        path: requestPath(),
        country: requestCountry(),
        createdCount,
        now: Date.now(),
      },
      createStore(await adminClient()),
    );
  } catch {
    console.error("Funnel first_listing_created was not recorded");
  }
}

export async function recordPaidEvent(
  signal: PaidSignal,
  hint?: TouchUtms | null,
): Promise<"inserted" | "duplicate" | "skipped"> {
  try {
    const db = await adminClient();
    const store = createStore(db);
    const anonymousId = signal.userId ? await store.latestAnonymousId(signal.userId) : null;
    const result = await recordFunnelEvent(
      {
        event: "paid",
        origin: "webhook",
        paid: signal,
        anonymousId,
        userId: signal.userId,
        utmSource: hint?.utm_source ?? null,
        utmMedium: hint?.utm_medium ?? null,
        utmCampaign: hint?.utm_campaign ?? null,
        country: signal.countryCode,
        now: Date.now(),
      },
      store,
    );
    if (result.duplicate) return "duplicate";
    return result.recorded ? "inserted" : "skipped";
  } catch (error) {
    const code = error instanceof Error && "code" in error ? String(error.code) : undefined;
    console.error("Funnel paid event was not recorded", {
      stripeEventId: signal.stripeEventId,
      code,
    });
    if (!paidInsertShouldFailWebhook(code)) return "skipped";
    throw error;
  }
}
