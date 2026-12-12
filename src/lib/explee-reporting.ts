export type FunnelSession = { id: string; customer_type: string | null; user_id: string | null };
export type FunnelEvent = { session_id: string; event_name: string; properties: unknown };
export function summarizeExpleeFunnels(sessions: FunnelSession[], events: FunnelEvent[]) {
 return (['broker','private_seller'] as const).map(customerType => {
  const cohort=sessions.filter(s=>s.customer_type===customerType);
  const state=new Map<string,Set<string>>();
  for(const event of events){const set=state.get(event.session_id)??new Set<string>();set.add(event.event_name);state.set(event.session_id,set);}
  const eligible=cohort.filter(s=>state.get(s.id)?.has('business_identification_completed'));
  const checked=eligible.filter(s=>state.get(s.id)?.has('checkout_started'));
  const paid=eligible.filter(s=>state.get(s.id)?.has('payment_succeeded'));
  const activated=paid.filter(s=>state.get(s.id)?.has(customerType==='broker'?'subscription_activated':'listing_published'));
  const abandoned=checked.filter(s=>events.some(e=>e.session_id===s.id&&e.event_name==='payment_failed'&&typeof e.properties==='object'&&e.properties!==null&&'reason' in e.properties&&e.properties.reason==='checkout_abandoned'));
  return { customerType, sessions:cohort.length, eligible:eligible.length, checkouts:checked.length, paid:paid.length, activated:activated.length, abandoned:abandoned.length, paidConversion:eligible.length?paid.length/eligible.length:null, checkoutConversion:checked.length?paid.filter(s=>state.get(s.id)?.has('checkout_started')).length/checked.length:null };
 });
}
