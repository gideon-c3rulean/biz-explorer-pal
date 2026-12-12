import { SUB_PLANS, LEGACY_SUB_PLANS } from './plans';

export type ActivationState = {
  emailVerified: boolean;
  profileReady: boolean;
  logoReady: boolean;
  listingCount: number;
  publishedCount: number;
};

export function nextActivationStep(state: ActivationState) {
  if (!state.emailVerified) return { kind: 'email', title: 'Confirm your email', detail: 'Check your inbox before continuing your brokerage setup.', to: '/account' as const, action: 'Review account' };
  if (!state.profileReady) return { kind: 'profile', title: 'Complete your broker profile', detail: 'Add your name and broker biography to your saved profile.', to: '/account' as const, action: 'Complete profile' };
  if (!state.logoReady) return { kind: 'branding', title: 'Add your firm branding', detail: 'Add your logo before preparing firm-branded deal documents.', to: '/branding' as const, action: 'Add firm branding' };
  if (state.listingCount === 0) return { kind: 'import', title: 'Bring your listings across', detail: 'Review a CSV or Excel spreadsheet and import eligible deals as private drafts. Existing listing credits apply.', to: '/import-listings' as const, action: 'Review listing spreadsheet' };
  if (state.publishedCount === 0) return { kind: 'publish', title: 'Review your first listing', detail: 'Open your saved listings and review an eligible draft before publication. Existing publication requirements apply.', to: '/dashboard' as const, action: 'Review saved listings' };
  return { kind: 'buyers', title: 'Match your buyer book', detail: 'Bring your buyer mandates into Buyer Book and match them to your saved deals.', to: '/buyer-book' as const, action: 'Open Buyer Book' };
}

export type AllowanceState = {
  status: string;
  plan_code: string;
  standard_quota: number;
  boosted_quota: number;
  used_standard: number;
  used_boosted: number;
  current_period_end: string | null;
};

/** Advisory only: never changes capacity, billing or publication rights. */
export function allowanceGuidance(subscription: AllowanceState | null, now: number) {
  if (!subscription || subscription.status !== 'active') return null;
  const end = subscription.current_period_end ? Date.parse(subscription.current_period_end) : NaN;
  if (!Number.isFinite(end) || end <= now) return null;
  const values = [subscription.standard_quota, subscription.boosted_quota, subscription.used_standard, subscription.used_boosted];
  if (values.some(value => !Number.isInteger(value) || value < 0)) return null;
  const standardNear = subscription.standard_quota > 0 && subscription.used_standard >= subscription.standard_quota * 0.8;
  const boostedNear = subscription.boosted_quota > 0 && subscription.used_boosted >= subscription.boosted_quota * 0.8;
  if (!standardNear && !boostedNear) return null;
  const current = [...SUB_PLANS, ...LEGACY_SUB_PLANS].find(plan => plan.code === subscription.plan_code);
  if (!current) return null;
  const next = SUB_PLANS.find(plan => plan.standard > current.standard
    && plan.standard >= subscription.standard_quota && plan.standard > subscription.used_standard
    && (!standardNear || plan.standard > subscription.standard_quota)
    && plan.boosted >= subscription.boosted_quota
    && (!boostedNear || plan.boosted > subscription.boosted_quota && plan.boosted > subscription.used_boosted));
  return {
    standardRemaining: Math.max(0, subscription.standard_quota - subscription.used_standard),
    boostedRemaining: Math.max(0, subscription.boosted_quota - subscription.used_boosted),
    standardNear, boostedNear,
    plan: next ? { code: next.code, name: next.name, standard: next.standard, boosted: next.boosted } : null,
    needsReview: !next,
  };
}