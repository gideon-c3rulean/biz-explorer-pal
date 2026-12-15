import { readAttribution } from "./acquisition";
import { attachFunnelIdentity, trackFunnelEvent } from "./analytics.functions";
import {
  FUNNEL_UTM_STORAGE_KEY,
  rememberFirstTouch,
  type TouchUtms,
} from "./analytics-record";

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
  const touch = persistFirstTouch(window.location.search);
  try {
    await trackFunnelEvent({
      data: {
        event,
        props: props ?? {},
        path: window.location.pathname,
        ...(touch.utm_source ? { utm_source: touch.utm_source } : {}),
        ...(touch.utm_medium ? { utm_medium: touch.utm_medium } : {}),
        ...(touch.utm_campaign ? { utm_campaign: touch.utm_campaign } : {}),
        referrer: attribution.referring_url,
      },
    });
  } catch {
    // Analytics must not block signup, listing creation or navigation.
  }
}

/** Keep the first landing's campaign parameters in this browser. A later visit does not replace them. */
function persistFirstTouch(search: string): TouchUtms {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(FUNNEL_UTM_STORAGE_KEY);
  } catch {
    stored = null;
  }
  const decision = rememberFirstTouch(stored, search);
  if (decision.persist) {
    try {
      localStorage.setItem(FUNNEL_UTM_STORAGE_KEY, JSON.stringify(decision.touch));
    } catch {
      // Private browsing can block storage. The server still keeps the first visit.
    }
  }
  return decision.touch;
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
