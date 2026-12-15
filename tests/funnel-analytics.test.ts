import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  FIRST_TOUCH_EVENTS,
  FUNNEL_EVENTS,
  UTM_MAX_LENGTH,
  VALUATION_FUNNEL_EVENTS,
  VALUATION_TRACKING_NOTE,
  checkoutPaidSignal,
  checkoutStartedProps,
  invoicePaidSignal,
  isUniqueViolation,
  paidInsertShouldFailWebhook,
  parseUtmSearch,
  recordFunnelEvent,
  rememberFirstTouch,
  sanitizeUtm,
  stripeTouchMetadata,
  touchFromStripeMetadata,
  type FunnelInsert,
  type FunnelStore,
  type PaidSignal,
} from "../src/lib/analytics-record";
import { VALUATION_FUNNEL_EVENTS as exportedValuationEvents } from "../src/lib/analytics";

const ANON = "11111111-1111-4111-8111-111111111111";
const USER = "af86a47f-e4df-43bd-a84c-7cdf44d4384a";
const NOW = Date.parse("2026-12-15T12:00:00.000Z");

function memory(recent = 0, listings = 0): FunnelStore & { rows: FunnelInsert[] } {
  const rows: FunnelInsert[] = [];
  return {
    rows,
    async insert(row) {
      if (
        row.stripe_event_id &&
        rows.some((existing) => existing.stripe_event_id === row.stripe_event_id)
      ) {
        return "duplicate";
      }
      rows.push(row);
      return "inserted";
    },
    async recentCount() {
      return recent;
    },
    async listingCount() {
      return listings;
    },
    async firstListingExists(userId) {
      return rows.some(
        (row) => row.event_name === "first_listing_created" && row.user_id === userId,
      );
    },
    async visitExists(anonymousId, day) {
      return rows.some(
        (row) =>
          row.event_name === "visit" &&
          row.anonymous_id === anonymousId &&
          row.created_at.slice(0, 10) === day,
      );
    },
    async signupExists(anonymousId, accountType) {
      return rows.some(
        (row) =>
          row.event_name === "signup_completed" &&
          row.anonymous_id === anonymousId &&
          row.props.account_type === accountType,
      );
    },
    async paidExists(stripeEventId) {
      return rows.some((row) => row.stripe_event_id === stripeEventId);
    },
    async attachUser(anonymousId, userId) {
      for (const row of rows) {
        if (row.anonymous_id === anonymousId && !row.user_id) row.user_id = userId;
      }
    },
    async latestAnonymousId(userId) {
      return (
        [...rows].reverse().find((row) => row.user_id === userId && row.anonymous_id)
          ?.anonymous_id ?? null
      );
    },
    async firstTouch(anonymousId, userId) {
      const matches = rows
        .filter((row) => row.event_name === "visit")
        .filter(
          (row) =>
            (anonymousId !== null && row.anonymous_id === anonymousId) ||
            (userId !== null && row.user_id === userId),
        )
        .sort((a, b) => a.created_at.localeCompare(b.created_at));
      const first = matches[0];
      if (!first) return null;
      return {
        utm_source: first.utm_source,
        utm_medium: first.utm_medium,
        utm_campaign: first.utm_campaign,
      };
    },
  };
}

const paidSignal: PaidSignal = {
  stripeEventId: "evt_test_paid_1",
  channel: "checkout",
  userId: USER,
  product: "private_listing_180d",
  countryCode: "AU",
  providerLookupKey: null,
};

describe("funnel allowlist", () => {
  test("exports valuation names for the parallel valuation page and rejects anything else", async () => {
    expect(exportedValuationEvents).toEqual(VALUATION_FUNNEL_EVENTS);
    expect(VALUATION_FUNNEL_EVENTS).toEqual([
      "valuation_started",
      "valuation_completed",
      "lead_captured",
    ]);
    for (const name of VALUATION_FUNNEL_EVENTS) expect(FUNNEL_EVENTS).toContain(name);
    expect(VALUATION_TRACKING_NOTE.toLowerCase()).toContain("email");

    const store = memory();
    const unknown = await recordFunnelEvent(
      { event: "page_view", origin: "client", anonymousId: ANON, userId: null, now: NOW },
      store,
    );
    const spoofedPaid = await recordFunnelEvent(
      {
        event: "paid",
        origin: "client",
        anonymousId: ANON,
        userId: USER,
        paid: paidSignal,
        now: NOW,
      },
      store,
    );
    const spoofedCheckout = await recordFunnelEvent(
      {
        event: "checkout_started",
        origin: "client",
        props: { product: "broker_solo_monthly" },
        anonymousId: ANON,
        userId: USER,
        country: "AU",
        now: NOW,
      },
      store,
    );
    expect(unknown.reason).toBe("allowlist");
    expect(spoofedPaid.reason).toBe("allowlist");
    expect(spoofedCheckout.reason).toBe("allowlist");
    expect(store.rows).toHaveLength(0);
  });

  test("records the free Deal Pack events and rejects a listing id in the props", async () => {
    const store = memory();
    const used = await recordFunnelEvent(
      {
        event: "free_deal_pack_used",
        origin: "client",
        props: { placement: "deal_desk" },
        anonymousId: ANON,
        userId: USER,
        path: "/deal-desk",
        now: NOW,
      },
      store,
    );
    const upsell = await recordFunnelEvent(
      {
        event: "upsell_viewed",
        origin: "client",
        props: { placement: "dashboard" },
        anonymousId: ANON,
        userId: USER,
        path: "/dashboard",
        now: NOW,
      },
      store,
    );
    const listing = await recordFunnelEvent(
      {
        event: "free_deal_pack_used",
        origin: "client",
        props: { placement: "deal_desk", listing_id: ANON },
        anonymousId: ANON,
        userId: USER,
        now: NOW,
      },
      store,
    );
    expect(used.recorded).toBe(true);
    expect(upsell.recorded).toBe(true);
    expect(listing.reason).toBe("props");
    expect(store.rows.map((row) => row.event_name)).toEqual([
      "free_deal_pack_used",
      "upsell_viewed",
    ]);
  });

  test("rejects emails and contact fields instead of storing them", async () => {
    const store = memory();
    const emailProp = await recordFunnelEvent(
      {
        event: "valuation_started",
        origin: "client",
        props: { email: "owner@example.com" },
        anonymousId: ANON,
        userId: null,
        now: NOW,
      },
      store,
    );
    const emailText = await recordFunnelEvent(
      {
        event: "lead_captured",
        origin: "client",
        props: { note: "reach me at owner@example.com" },
        anonymousId: ANON,
        userId: null,
        now: NOW,
      },
      store,
    );
    const phone = await recordFunnelEvent(
      {
        event: "signup_completed",
        origin: "client",
        props: { account_type: "broker", phone: "0400000000" },
        anonymousId: ANON,
        userId: null,
        now: NOW,
      },
      store,
    );
    expect(emailProp.reason).toBe("pii");
    expect(emailText.reason).toBe("pii");
    expect(phone.reason).toBe("pii");
    expect(store.rows).toHaveLength(0);
  });
});

describe("funnel server insert", () => {
  test("records a private-seller signup, strips query strings, and attaches the user to earlier events", async () => {
    const store = memory();
    await recordFunnelEvent(
      {
        event: "visit",
        origin: "client",
        anonymousId: ANON,
        userId: null,
        path: "/valuation",
        referrer: "https://news.example/story?utm=1",
        utmSource: "newsletter",
        country: "au",
        now: NOW,
      },
      store,
    );
    const signup = await recordFunnelEvent(
      {
        event: "signup_completed",
        origin: "client",
        props: { account_type: "private_seller" },
        anonymousId: ANON,
        userId: USER,
        path: "/auth?email=owner@example.com",
        referrer: "https://evil.example/in?email=owner@example.com",
        now: NOW,
      },
      store,
    );
    expect(signup.recorded).toBe(true);
    expect(store.rows[0]).toMatchObject({
      event_name: "visit",
      user_id: USER,
      path: "/valuation",
      referrer: "https://news.example/story",
      utm_source: "newsletter",
      country: "AU",
      stripe_event_id: null,
    });
    expect(store.rows[1]).toMatchObject({
      event_name: "signup_completed",
      user_id: USER,
      props: { account_type: "private_seller" },
      path: null,
      referrer: null,
      utm_source: "newsletter",
      utm_medium: null,
      utm_campaign: null,
    });
    expect(JSON.stringify(store.rows)).not.toContain("@");
  });

  test("stops inserting once the anonymous id is over the rate limit", async () => {
    const store = memory(30);
    const result = await recordFunnelEvent(
      { event: "valuation_completed", origin: "client", anonymousId: ANON, userId: null, now: NOW },
      store,
    );
    expect(result.reason).toBe("rate_limit");
    expect(store.rows).toHaveLength(0);
  });

  test("records first listing only for the batch that created that user's inventory", async () => {
    const empty = memory(0, 0);
    const missing = await recordFunnelEvent(
      {
        event: "first_listing_created",
        origin: "client",
        props: { channel: "draft" },
        anonymousId: ANON,
        userId: USER,
        now: NOW,
      },
      empty,
    );
    expect(missing.reason).toBe("not_first_listing");

    const existing = memory(0, 4);
    const later = await recordFunnelEvent(
      {
        event: "first_listing_created",
        origin: "server",
        props: { channel: "import" },
        anonymousId: ANON,
        userId: USER,
        createdCount: 1,
        now: NOW,
      },
      existing,
    );
    expect(later.reason).toBe("not_first_listing");

    const store = memory(0, 3);
    const imported = await recordFunnelEvent(
      {
        event: "first_listing_created",
        origin: "server",
        props: { channel: "import" },
        anonymousId: ANON,
        userId: USER,
        createdCount: 3,
        now: NOW,
      },
      store,
    );
    const replay = await recordFunnelEvent(
      {
        event: "first_listing_created",
        origin: "server",
        props: { channel: "import" },
        anonymousId: ANON,
        userId: USER,
        createdCount: 3,
        now: NOW,
      },
      store,
    );
    expect(imported.recorded).toBe(true);
    expect(store.rows[0]?.props).toEqual({ channel: "import" });
    expect(replay.duplicate).toBe(true);
    expect(store.rows).toHaveLength(1);
  });

  test("checkout_started stores the catalogue product and lookup key", async () => {
    expect(checkoutStartedProps("private_listing_180d", "AU")?.lookup_key).toBe(
      "utopia_202612_private_listing_180d_aud_gst",
    );
    expect(checkoutStartedProps("broker_growth_monthly", "NZ")?.lookup_key).toBe(
      "utopia_202612_broker_growth_monthly_aud_ex_gst",
    );
    const store = memory();
    const started = await recordFunnelEvent(
      {
        event: "checkout_started",
        origin: "checkout",
        props: { product: "broker_solo_monthly" },
        anonymousId: ANON,
        userId: USER,
        country: "AU",
        now: NOW,
      },
      store,
    );
    expect(started.recorded).toBe(true);
    expect(store.rows[0]?.props).toEqual({
      product: "broker_solo_monthly",
      lookup_key: "utopia_202612_broker_solo_monthly_aud_gst",
    });
  });
});

describe("paid webhook idempotency", () => {
  test("a successful checkout can be recorded once per Stripe event", async () => {
    expect(
      checkoutPaidSignal({
        type: "checkout.session.completed",
        paymentStatus: "unpaid",
        stripeEventId: "evt_test_unpaid",
        userId: USER,
        product: "private_listing_180d",
        countryCode: "AU",
      }),
    ).toBeNull();
    expect(
      invoicePaidSignal({
        type: "customer.subscription.updated",
        stripeEventId: "evt_test_update",
        userId: USER,
        product: "broker_solo_monthly",
        countryCode: "AU",
        providerLookupKey: null,
      }),
    ).toBeNull();
    const signal = checkoutPaidSignal({
      type: "checkout.session.async_payment_succeeded",
      paymentStatus: "paid",
      stripeEventId: "evt_test_paid_1",
      userId: USER,
      product: "private_listing_180d",
      countryCode: "AU",
    });
    expect(signal?.channel).toBe("checkout");

    const store = memory();
    const first = await recordFunnelEvent(
      {
        event: "paid",
        origin: "webhook",
        paid: signal ?? paidSignal,
        anonymousId: null,
        userId: USER,
        country: "AU",
        now: NOW,
      },
      store,
    );
    const replay = await recordFunnelEvent(
      {
        event: "paid",
        origin: "webhook",
        paid: signal ?? paidSignal,
        anonymousId: null,
        userId: USER,
        country: "AU",
        now: NOW,
      },
      store,
    );
    const invoice = invoicePaidSignal({
      type: "invoice.paid",
      stripeEventId: "evt_test_invoice_2",
      userId: USER,
      product: "broker_solo_monthly",
      countryCode: "AU",
      providerLookupKey: "utopia_202612_broker_solo_monthly_aud_gst",
    });
    const secondEvent = await recordFunnelEvent(
      {
        event: "paid",
        origin: "webhook",
        paid: invoice ?? paidSignal,
        anonymousId: ANON,
        userId: USER,
        country: "AU",
        now: NOW,
      },
      store,
    );
    expect(first.recorded).toBe(true);
    expect(replay.duplicate).toBe(true);
    expect(secondEvent.recorded).toBe(true);
    expect(store.rows.map((row) => row.stripe_event_id)).toEqual([
      "evt_test_paid_1",
      "evt_test_invoice_2",
    ]);
    expect(store.rows[0]?.props.lookup_key).toBe("utopia_202612_private_listing_180d_aud_gst");
    expect(isUniqueViolation("23505")).toBe(true);
    expect(isUniqueViolation("23503")).toBe(false);
    expect(paidInsertShouldFailWebhook("42P01")).toBe(false);
    expect(paidInsertShouldFailWebhook("PGRST205")).toBe(false);
    expect(paidInsertShouldFailWebhook(undefined)).toBe(true);
  });
});

const FIRST_LANDING = {
  utm_source: "email",
  utm_medium: "cold",
  utm_campaign: "dec14",
};

describe("utm parsing", () => {
  test("reads the three landing parameters and drops everything else", () => {
    expect(parseUtmSearch("?utm_source=email&utm_medium=cold&utm_campaign=dec14")).toEqual(
      FIRST_LANDING,
    );
    expect(parseUtmSearch("utm_source=%20email%20&utm_medium=cold&utm_campaign=%20dec14%20")).toEqual(
      FIRST_LANDING,
    );
    expect(
      parseUtmSearch("?utm_source=email&email=owner@example.com&utm_content=secret&gclid=abc"),
    ).toEqual({ utm_source: "email", utm_medium: null, utm_campaign: null });
  });

  test("trims, caps the length, and drops values outside the safe charset", () => {
    expect(sanitizeUtm("  email  ")).toBe("email");
    expect(sanitizeUtm("a".repeat(UTM_MAX_LENGTH + 40))).toBe("a".repeat(UTM_MAX_LENGTH));
    expect(sanitizeUtm("  ")).toBeNull();
    expect(sanitizeUtm(12)).toBeNull();
    expect(sanitizeUtm("cold<script>")).toBeNull();
    expect(sanitizeUtm("owner@example.com")).toBeNull();
    expect(sanitizeUtm("https://partner.example/land?email=owner@example.com&token=secret")).toBeNull();
    expect(sanitizeUtm("spring sale")).toBeNull();
    expect(parseUtmSearch("?utm_source=owner%40example.com&utm_medium=cold&utm_campaign=dec14")).toEqual({
      utm_source: null,
      utm_medium: "cold",
      utm_campaign: "dec14",
    });
  });

  test("keeps the first landing in the browser and ignores a later query string", () => {
    const first = rememberFirstTouch(null, "?utm_source=email&utm_medium=cold&utm_campaign=dec14");
    expect(first.persist).toBe(true);
    expect(first.touch).toEqual(FIRST_LANDING);
    const later = rememberFirstTouch(
      JSON.stringify(first.touch),
      "?utm_source=google&utm_medium=cpc&utm_campaign=jan&email=owner@example.com",
    );
    expect(later.persist).toBe(false);
    expect(later.touch).toEqual(FIRST_LANDING);
    const direct = rememberFirstTouch(JSON.stringify({ utm_source: null, utm_medium: null, utm_campaign: null }), "?utm_source=email");
    expect(direct.persist).toBe(false);
    expect(direct.touch).toEqual({ utm_source: null, utm_medium: null, utm_campaign: null });
  });

  test("a referring link's query string is not stored", async () => {
    const store = memory();
    await recordFunnelEvent(
      {
        event: "visit",
        origin: "client",
        anonymousId: ANON,
        userId: null,
        path: "/",
        referrer: "https://partner.example/land?email=owner@example.com&utm_source=partner&token=secret",
        now: NOW,
      },
      store,
    );
    expect(store.rows[0]?.referrer).toBeNull();
    expect(store.rows[0]?.utm_source).toBeNull();
    expect(store.rows[0]?.utm_medium).toBeNull();
    expect(store.rows[0]?.utm_campaign).toBeNull();
    expect(JSON.stringify(store.rows)).not.toContain("owner@example.com");
    expect(JSON.stringify(store.rows)).not.toContain("token");
    expect(JSON.stringify(store.rows)).not.toContain("?");
  });
});

describe("first-touch attribution", () => {
  test("the first visit is kept and copied onto signup, first listing, checkout and the paid webhook", async () => {
    expect(FIRST_TOUCH_EVENTS).toEqual([
      "visit",
      "signup_completed",
      "first_listing_created",
      "checkout_started",
      "paid",
    ]);
    const store = memory(0, 1);
    const visit = await recordFunnelEvent(
      {
        event: "visit",
        origin: "client",
        anonymousId: ANON,
        userId: null,
        path: "/",
        utmSource: " email ",
        utmMedium: "cold",
        utmCampaign: "dec14",
        now: NOW,
      },
      store,
    );
    const sameDay = await recordFunnelEvent(
      {
        event: "visit",
        origin: "client",
        anonymousId: ANON,
        userId: null,
        utmSource: "google",
        utmMedium: "cpc",
        utmCampaign: "jan",
        now: NOW + 60_000,
      },
      store,
    );
    const nextDay = await recordFunnelEvent(
      {
        event: "visit",
        origin: "client",
        anonymousId: ANON,
        userId: null,
        utmSource: "google",
        utmMedium: "cpc",
        utmCampaign: "jan",
        now: NOW + 86_400_000,
      },
      store,
    );
    const signup = await recordFunnelEvent(
      {
        event: "signup_completed",
        origin: "client",
        props: { account_type: "broker" },
        anonymousId: ANON,
        userId: USER,
        utmSource: "google",
        utmMedium: "cpc",
        utmCampaign: "jan",
        now: NOW + 86_400_000,
      },
      store,
    );
    const listing = await recordFunnelEvent(
      {
        event: "first_listing_created",
        origin: "server",
        props: { channel: "import" },
        anonymousId: ANON,
        userId: USER,
        createdCount: 1,
        now: NOW + 86_400_000,
      },
      store,
    );
    const checkout = await recordFunnelEvent(
      {
        event: "checkout_started",
        origin: "checkout",
        props: { product: "broker_solo_monthly" },
        anonymousId: ANON,
        userId: USER,
        country: "AU",
        now: NOW + 86_400_000,
      },
      store,
    );
    const laterCampaign = touchFromStripeMetadata({
      utm_source: "google",
      utm_medium: "cpc",
      utm_campaign: "jan",
      email: "owner@example.com",
    });
    const paid = await recordFunnelEvent(
      {
        event: "paid",
        origin: "webhook",
        paid: paidSignal,
        anonymousId: null,
        userId: USER,
        utmSource: laterCampaign.utm_source,
        utmMedium: laterCampaign.utm_medium,
        utmCampaign: laterCampaign.utm_campaign,
        country: "AU",
        now: NOW + 86_400_000,
      },
      store,
    );

    expect(visit.recorded).toBe(true);
    expect(sameDay.duplicate).toBe(true);
    expect(nextDay.recorded).toBe(true);
    expect(signup.recorded).toBe(true);
    expect(listing.recorded).toBe(true);
    expect(checkout.recorded).toBe(true);
    expect(paid.recorded).toBe(true);
    expect(store.rows.map((row) => row.event_name)).toEqual([
      "visit",
      "visit",
      "signup_completed",
      "first_listing_created",
      "checkout_started",
      "paid",
    ]);
    for (const row of store.rows) {
      expect(row.utm_source).toBe("email");
      expect(row.utm_medium).toBe("cold");
      expect(row.utm_campaign).toBe("dec14");
    }
    expect(store.rows[0]?.user_id).toBe(USER);
    expect(JSON.stringify(store.rows)).not.toContain("@");
    expect(JSON.stringify(store.rows)).not.toContain("google");
  });

  test("the paid webhook uses checkout metadata only when the visitor has no visit", async () => {
    const metadata = {
      utm_source: " email ",
      utm_medium: "cold",
      utm_campaign: "dec14",
      email: "owner@example.com",
      referrer: "https://partner.example/land?token=secret",
    };
    const hint = touchFromStripeMetadata(metadata);
    expect(hint).toEqual(FIRST_LANDING);
    expect(stripeTouchMetadata(hint)).toEqual(FIRST_LANDING);
    expect(stripeTouchMetadata({ utm_source: null, utm_medium: "bad value", utm_campaign: "dec14" })).toEqual({
      utm_campaign: "dec14",
    });

    const store = memory();
    const paid = await recordFunnelEvent(
      {
        event: "paid",
        origin: "webhook",
        paid: { ...paidSignal, stripeEventId: "evt_test_paid_meta" },
        anonymousId: null,
        userId: USER,
        utmSource: hint.utm_source,
        utmMedium: hint.utm_medium,
        utmCampaign: hint.utm_campaign,
        country: "AU",
        now: NOW,
      },
      store,
    );
    expect(paid.recorded).toBe(true);
    expect(store.rows[0]).toMatchObject({
      event_name: "paid",
      ...FIRST_LANDING,
    });
    expect(JSON.stringify(store.rows)).not.toContain("token");
    expect(JSON.stringify(store.rows)).not.toContain("@");
  });
});

describe("utm migration", () => {
  test("the supabase and drizzle scripts match and do not open a public read", () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), "..");
    const supabase = readFileSync(
      join(root, "supabase/migrations/20261216090000_funnel_utm_attribution.sql"),
      "utf8",
    );
    const drizzle = readFileSync(
      join(root, "drizzle/migrations/0033_funnel_utm_attribution.sql"),
      "utf8",
    );
    expect(drizzle).toBe(supabase);
    expect(supabase).toContain("funnel_events_utm_safe");
    expect(supabase.toLowerCase()).not.toContain("disable row level security");
    expect(supabase.toLowerCase()).not.toContain("to anon");
    expect(supabase.toLowerCase()).not.toContain("to public");
    expect(supabase.toLowerCase()).not.toContain("create policy");
  });
});
