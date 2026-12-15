import { describe, expect, test } from "bun:test";
import {
  FUNNEL_EVENTS,
  VALUATION_FUNNEL_EVENTS,
  VALUATION_TRACKING_NOTE,
  checkoutPaidSignal,
  checkoutStartedProps,
  invoicePaidSignal,
  isUniqueViolation,
  paidInsertShouldFailWebhook,
  recordFunnelEvent,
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
