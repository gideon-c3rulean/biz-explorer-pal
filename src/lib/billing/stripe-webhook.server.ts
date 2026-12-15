import Stripe from "stripe";

const MAX_BODY_BYTES = 1024 * 1024;

export type StripeWebhookEnv = {
  webhookSecret: string | undefined;
  stripeSecretKey: string | undefined;
};

export function readStripeWebhookEnv(env: NodeJS.ProcessEnv = process.env): StripeWebhookEnv {
  return {
    webhookSecret: env["STRIPE_WEBHOOK_SECRET"]?.trim() || undefined,
    stripeSecretKey: env["STRIPE_SECRET_KEY"]?.trim() || undefined,
  };
}

export type AcceptedStripeWebhook = {
  ok: true;
  event: Stripe.Event;
  stripeKey: string;
};

export type RejectedStripeWebhook = {
  ok: false;
  response: Response;
};

/**
 * Verifies a Stripe webhook with the raw body and STRIPE_WEBHOOK_SECRET.
 * Missing configuration fails closed before any fulfilment. A missing or
 * invalid signature is rejected with 400 and is not processed.
 */
export async function acceptStripeWebhook(
  request: Request,
  env: StripeWebhookEnv,
): Promise<AcceptedStripeWebhook | RejectedStripeWebhook> {
  const secret = env.webhookSecret?.trim();
  if (!secret) {
    console.error(
      "Stripe webhook rejected because STRIPE_WEBHOOK_SECRET is not configured. No event was processed.",
    );
    return {
      ok: false,
      response: new Response("Payment notifications are not configured", { status: 500 }),
    };
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return { ok: false, response: new Response("Signature required", { status: 400 }) };
  }

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return { ok: false, response: new Response("Payload too large", { status: 413 }) };
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return { ok: false, response: new Response("Payload too large", { status: 413 }) };
  }

  let event: Stripe.Event;
  try {
    event = await Stripe.webhooks.constructEventAsync(
      raw,
      signature,
      secret,
      undefined,
      Stripe.createSubtleCryptoProvider(),
    );
  } catch {
    return { ok: false, response: new Response("Invalid signature", { status: 400 }) };
  }

  const stripeKey = env.stripeSecretKey?.trim();
  if (!stripeKey) {
    console.error(
      "Stripe webhook rejected because STRIPE_SECRET_KEY is not configured. No event was processed.",
      { eventId: event.id, type: event.type },
    );
    return {
      ok: false,
      response: new Response("Payment notifications are not configured", { status: 500 }),
    };
  }

  return { ok: true, event, stripeKey };
}
