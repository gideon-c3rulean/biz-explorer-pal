export const VALUATION_FUNNEL_EVENTS = [
  "valuation_started",
  "valuation_completed",
  "lead_captured",
] as const;

export type FunnelEventName = (typeof VALUATION_FUNNEL_EVENTS)[number] | (string & {});

export type FunnelProps = Record<string, string | number | boolean | null>;

/**
 * Funnel analytics entry point. Forwards to the Lovable events contract when the
 * host page has installed it, and otherwise logs a debug line so a later wiring
 * change can replace this module without hunting call sites.
 */
export function track(event: FunnelEventName, props: FunnelProps = {}) {
  if (typeof window !== "undefined" && window.__lovableEvents?.track) {
    window.__lovableEvents.track(event, props);
    return;
  }
  console.debug("[funnel]", event, props);
}
