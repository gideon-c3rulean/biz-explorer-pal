import { describe, expect, test } from "bun:test";
import Stripe from "stripe";
import {
  acceptStripeWebhook,
  type StripeWebhookEnv,
} from "../src/lib/billing/stripe-webhook.server";

const WEBHOOK_SECRET = "whsec_test_signature_only";
const STRIPE_KEY = "sk_test_signature_only";

function eventPayload() {
  return JSON.stringify({
    id: "evt_test_signature",
    object: "event",
    api_version: "2026-01-28.clover",
    created: Math.floor(Date.now() / 1000),
    type: "checkout.session.completed",
    livemode: false,
    pending_webhooks: 1,
    request: { id: null, idempotency_key: null },
    data: { object: { id: "cs_test_signature", object: "checkout.session" } },
  });
}

async function signedRequest(payload: string, secret: string, signature?: string | null) {
  const header =
    signature === undefined
      ? await Stripe.webhooks.generateTestHeaderStringAsync({ payload, secret })
      : signature;
  const headers = new Headers({ "content-type": "application/json" });
  if (header) headers.set("stripe-signature", header);
  return new Request("https://utopia.broker/api/public/stripe-webhook", {
    method: "POST",
    headers,
    body: payload,
  });
}

function env(overrides: Partial<StripeWebhookEnv> = {}): StripeWebhookEnv {
  return { webhookSecret: WEBHOOK_SECRET, stripeSecretKey: STRIPE_KEY, ...overrides };
}

describe("stripe webhook signatures", () => {
  test("accepts a signature over the raw body", async () => {
    const payload = eventPayload();
    const errors: unknown[][] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args);
    };
    try {
      const result = await acceptStripeWebhook(await signedRequest(payload, WEBHOOK_SECRET), env());
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.event.id).toBe("evt_test_signature");
        expect(result.event.type).toBe("checkout.session.completed");
        expect(result.stripeKey).toBe(STRIPE_KEY);
      }
      expect(errors).toHaveLength(0);
    } finally {
      console.error = original;
    }
  });

  test("rejects an invalid signature with 400 and does not return an event", async () => {
    const payload = eventPayload();
    const result = await acceptStripeWebhook(
      await signedRequest(payload, WEBHOOK_SECRET, "t=1,v1=deadbeef"),
      env(),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(400);
      expect(await result.response.text()).toBe("Invalid signature");
    }
  });

  test("rejects a body that does not match its signature", async () => {
    const payload = eventPayload();
    const signed = await signedRequest(payload, WEBHOOK_SECRET);
    const tampered = new Request(signed.url, {
      method: "POST",
      headers: signed.headers,
      body: payload.replace("evt_test_signature", "evt_test_tampered"),
    });
    const result = await acceptStripeWebhook(tampered, env());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(400);
  });

  test("rejects a missing signature with 400", async () => {
    const payload = eventPayload();
    const result = await acceptStripeWebhook(
      await signedRequest(payload, WEBHOOK_SECRET, null),
      env(),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(400);
      expect(await result.response.text()).toBe("Signature required");
    }
  });

  test("fails closed when the webhook secret is not configured", async () => {
    const payload = eventPayload();
    const errors: unknown[][] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args);
    };
    try {
      const result = await acceptStripeWebhook(
        await signedRequest(payload, WEBHOOK_SECRET),
        env({ webhookSecret: undefined }),
      );
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.response.status).toBe(500);
        const text = await result.response.text();
        expect(text).toBe("Payment notifications are not configured");
        expect(text).not.toContain("whsec");
      }
      expect(errors.some((line) => String(line[0]).includes("STRIPE_WEBHOOK_SECRET"))).toBe(true);
      expect(JSON.stringify(errors)).not.toContain(WEBHOOK_SECRET);
    } finally {
      console.error = original;
    }
  });

  test("fails closed after a valid signature when the Stripe secret key is not configured", async () => {
    const payload = eventPayload();
    const errors: unknown[][] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args);
    };
    try {
      const result = await acceptStripeWebhook(
        await signedRequest(payload, WEBHOOK_SECRET),
        env({ stripeSecretKey: "  " }),
      );
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.response.status).toBe(500);
      expect(errors.some((line) => String(line[0]).includes("STRIPE_SECRET_KEY"))).toBe(true);
      expect(JSON.stringify(errors)).not.toContain(WEBHOOK_SECRET);
    } finally {
      console.error = original;
    }
  });
});
