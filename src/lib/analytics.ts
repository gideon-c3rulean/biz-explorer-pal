import { readAttribution } from "./acquisition";
import { attachFunnelIdentity, trackFunnelEvent } from "./analytics.functions";

export {
  CLIENT_FUNNEL_EVENTS,
  FUNNEL_ANON_COOKIE,
  FUNNEL_EVENTS,
  FUNNEL_RATE_LIMIT,
  VALUATION_FUNNEL_EVENTS,
  VALUATION_TRACKING_NOTE,
  checkoutPaidSignal,
  checkoutStartedProps,
  invoicePaidSignal,
  isFunnelEvent,
  isUniqueViolation,
  paidInsertShouldFailWebhook,
  recordFunnelEvent,
} from "./analytics-record";

export type {
  ClientFunnelEvent,
  FunnelEventName,
  FunnelInsert,
  PaidSignal,
} from "./analytics-record";

type EmptyEvent = "visit" | "valuation_started" | "valuation_completed" | "lead_captured";

/** Non-blocking first-party funnel event. Failures are swallowed. */
export function track(event: EmptyEvent): Promise<void>;
export function track(
  event: "signup_completed",
  props: { account_type: "broker" | "private_seller" },
): Promise<void>;
export function track(
  event: "first_listing_created",
  props: { channel: "draft" | "import" | "explee" },
): Promise<void>;
export function track(
  event: "free_deal_pack_used",
  props: { placement: "deal_desk" },
): Promise<void>;
export function track(
  event: "upsell_viewed",
  props: { placement: "deal_desk" | "dashboard" },
): Promise<void>;
export async function track(
  event:
    | EmptyEvent
    | "signup_completed"
    | "first_listing_created"
    | "free_deal_pack_used"
    | "upsell_viewed",
  props?: {
    account_type?: "broker" | "private_seller";
    channel?: "draft" | "import" | "explee";
    placement?: "deal_desk" | "dashboard";
  },
): Promise<void> {
  if (typeof window === "undefined") return;
  const attribution = readAttribution();
  try {
    await trackFunnelEvent({
      data: {
        event,
        props: props ?? {},
        path: window.location.pathname,
        utm_source: attribution.utm_source,
        utm_medium: attribution.utm_medium,
        utm_campaign: attribution.utm_campaign,
        referrer: attribution.referring_url,
      },
    });
  } catch {
    // Analytics must not block signup, listing creation or navigation.
  }
}

/** Link earlier anonymous events to the signed-in user. Failures are swallowed. */
export async function attachFunnelUser(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    await attachFunnelIdentity();
  } catch {
    // Linking history must not block sign-in.
  }
}
