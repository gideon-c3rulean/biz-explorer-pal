import { createServerFn } from '@tanstack/react-start';
import { getCookie, getRequestUrl, setResponseHeader } from '@tanstack/react-start/server';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { ENABLED_COUNTRIES, getCountry } from './geo';
import { customerTypeSchema, EXPLEE_SESSION_COOKIE, expleeSessionPayloadSchema } from './explee';
import { offerPriceInCountry, getProductOffer, requireProductOffer } from './commerce-catalogue';
import { oneTimeStatementDescriptor, taxCountryForSubscriptionPrice } from './billing/catalogue-prices';
import { assertPlanFits, commerceCapacitySchema } from './commerce-capacity';

const checkoutInputSchema = z.object({
  customerType: customerTypeSchema,
  planCode: z.string().trim().min(1).max(80),
  countryCode: z.string().trim().toUpperCase().refine((code) => ENABLED_COUNTRIES.some((country) => country.code === code), 'Choose a supported country.'),
});

async function tokenHash(token: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function slugify(value: string) {
  const base = value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80) || 'business-listing';
  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}

export const startExpleeCheckout = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => checkoutInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    setResponseHeader('cache-control', 'no-store');
    const offer = requireProductOffer(data.planCode);
    if (data.customerType === 'private_seller' && offer.code !== 'private_listing_180d') {
      throw new Error('Choose the private-seller single-listing product.');
    }
    if (data.customerType === 'broker' && offer.customer === 'private_seller') {
      throw new Error('Choose a broker subscription.');
    }

    const token = getCookie(EXPLEE_SESSION_COOKIE);
    if (!token) throw new Error('Resume your Explee onboarding session first.');
    const hash = await tokenHash(token);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: onboarding, error: sessionError } = await supabaseAdmin
      .from('explee_onboarding_sessions')
      .select('*')
      .eq('token_hash', hash)
      .maybeSingle();
    if (sessionError || !onboarding || onboarding.status !== 'active' || new Date(onboarding.expires_at).getTime() <= Date.now()) {
      throw new Error('Your onboarding session has expired. Please start again.');
    }
    if (onboarding.customer_type !== data.customerType || onboarding.user_id !== context.userId) {
      throw new Error('Link this onboarding session to your signed-in account first.');
    }

    const { error: eventError } = await supabaseAdmin.rpc('mutate_explee_session', {
      p_token_hash: hash,
      p_expected_customer_type: data.customerType,
      p_payload: expleeSessionPayloadSchema.parse(onboarding.payload ?? {}),
      p_event_name: 'checkout_started',
      p_properties: { product: offer.code, country: data.countryCode },
    });
    if (eventError) throw new Error(eventError.message);

    const key = process.env['STRIPE_SECRET_KEY'];
    const webhookSecret = process.env['STRIPE_WEBHOOK_SECRET'];
    if (!key || !webhookSecret) throw new Error('Verified checkout and fulfilment are not configured. No payment has been taken.');
    const { data: { user }, error: userError } = await context.supabase.auth.getUser();
    if (userError || !user?.email) throw new Error('Your account needs a verified email address.');

    try {
      const { default: Stripe } = await import('stripe');
      const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
      const { data: existing } = await context.supabase.from('subscriptions').select('stripe_customer_id,status,current_period_end').eq('user_id', context.userId).order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (offer.kind === 'sub' && existing?.current_period_end && Date.parse(existing.current_period_end) > Date.now() && ['active','canceled','cancelled','past_due'].includes(existing.status)) throw new Error('Manage your existing subscription rather than buying a second one.');
      const customer = existing?.stripe_customer_id ?? (await stripe.customers.create({
        email: user.email,
        metadata: { user_id: context.userId },
      }, { idempotencyKey: `customer:${context.userId}` })).id;
      
      const price = offerPriceInCountry(offer, data.countryCode);
      const origin = new URL(getRequestUrl()).origin;
      const metadata = {
        user_id: context.userId,
        plan_code: offer.code,
        plan_kind: offer.kind,
        standard: String(offer.standardAllowance),
        boosted: String(offer.boostedAllowance),
        currency: price.currency,
        country_code: data.countryCode,
        catalogue_version: "2026-12",
        amount_cents: String(price.includingTax),
        explee_session_id: onboarding.id,
        customer_type: data.customerType,
      };
      const { cataloguePrice } = await import('./billing/catalogue-price.server');
      const priceId = await cataloguePrice(stripe, offer, data.countryCode);
      const session = await stripe.checkout.sessions.create({
        mode: offer.kind === 'sub' ? 'subscription' : 'payment',
        customer,
        line_items: [{ price: priceId, quantity: 1 }],
        success_url: `${origin}/explee?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/explee?checkout=cancelled`,
        metadata,
        adaptive_pricing: { enabled: true },
        ...(offer.kind === 'sub' ? { subscription_data: { metadata } } : { payment_intent_data: oneTimeStatementDescriptor() }),
      }, { idempotencyKey: `explee:${onboarding.id}:${offer.code}:${data.countryCode}:${Math.floor(Date.now() / 1800000)}` });
      if (!session.url) throw new Error('The payment provider did not return a checkout URL.');
      const { recordCheckoutStarted } = await import('./analytics.server');
      await recordCheckoutStarted(context.userId, offer.code, data.countryCode);
      await import('./owner-alerts.server')
        .then((mod) => mod.notifyCheckoutStarted({
          sessionId: session.id,
          productCode: offer.code,
          productName: offer.name,
          amountMinor: price.includingTax,
          currency: price.currency,
        }))
        .catch((error: unknown) => {
          console.error('Owner checkout alert failed.', { name: error instanceof Error ? error.name : 'Error' });
        });
      return { url: session.url };
    } catch (error) {
      console.error('Explee checkout creation failed', error instanceof Error ? error.message : 'unknown error');
      if (error instanceof Error && error.message.includes('No payment has been taken')) throw error;
      throw new Error('Secure checkout could not be started. Your onboarding progress is saved; please try again.');
    }
  });

export const publishApprovedExpleeListing = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader('cache-control', 'no-store');
    const token = getCookie(EXPLEE_SESSION_COOKIE);
    if (!token) throw new Error('Resume your seller onboarding session first.');
    const hash = await tokenHash(token);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: onboarding, error: sessionError } = await supabaseAdmin
      .from('explee_onboarding_sessions')
      .select('id, payload')
      .eq('token_hash', hash)
      .eq('user_id', context.userId)
      .eq('customer_type', 'private_seller')
      .maybeSingle();
    if (sessionError || !onboarding) throw new Error('Seller onboarding session not found.');
    const payload = expleeSessionPayloadSchema.parse(onboarding.payload ?? {});
    const title = payload.privateSeller?.generatedListing?.title ?? 'Business listing';
    const slug = slugify(title);
    const { data: listingId, error } = await context.supabase.rpc('publish_explee_private_listing', {
      p_token_hash: hash,
      p_slug: slug,
    });
    if (error) throw new Error(error.message);
    await import('./owner-alerts.server')
      .then((mod) => mod.notifyFirstListingForUser(context.userId, 1))
      .catch((error: unknown) => {
        console.error('Owner first-listing alert failed.', { name: error instanceof Error ? error.name : 'Error' });
      });
    const { recordFirstListing } = await import('./analytics.server');
    await recordFirstListing(context.userId, 1, 'explee');
    const { data: listing, error: readError } = await context.supabase
      .from('listings')
      .select('id, slug')
      .eq('id', listingId)
      .eq('owner_id', context.userId)
      .single();
    if (readError) throw new Error('Your listing was fulfilled but could not be reloaded. Open your dashboard to review it.');
    return { listingId: listing.id, slug: listing.slug, url: `/listings/${listing.slug}` };
  });


const catalogueCheckoutSchema = checkoutInputSchema.omit({ customerType: true }).extend({ listingId: z.string().uuid().optional() });
const PAID_BROKER_PLANS = ['broker_solo_monthly', 'broker_growth_monthly', 'broker_scale_monthly'];

export const startCatalogueCheckout = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => catalogueCheckoutSchema.parse(input))
  .handler(async ({ data, context }) => {
    const offer = requireProductOffer(data.planCode);
    const key = process.env['STRIPE_SECRET_KEY'];
    if (!key || !process.env['STRIPE_WEBHOOK_SECRET']) throw new Error('Verified checkout and fulfilment are not configured. No payment has been taken.');
    const { data: { user } } = await context.supabase.auth.getUser();
    if (!user?.email || !user.email_confirmed_at) throw new Error('Confirm your account email before payment.');
    const { data: existing, error } = await context.supabase.from('subscriptions').select('stripe_customer_id,status,current_period_end,plan_code').eq('user_id', context.userId).eq('entitlement_model', 'slots').order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (error) throw new Error('Existing billing could not be checked.');
    const baseActive = Boolean(existing?.plan_code && PAID_BROKER_PLANS.includes(existing.plan_code) && existing.current_period_end && Date.parse(existing.current_period_end) > Date.now() && ['active', 'canceled', 'cancelled'].includes(existing.status));
    if ((offer.addon || offer.perListing) && !baseActive) throw new Error('An active Solo, Growth or Scale plan is required. No payment has been taken.');
    if (offer.perListing) {
      if (!data.listingId) throw new Error('Choose a listing. No payment has been taken.');
      const { data: listing, error: listingError } = await context.supabase.from('listings').select('id').eq('id', data.listingId).eq('owner_id', context.userId).maybeSingle();
      if (listingError || !listing) throw new Error('Listing not found. No payment has been taken.');
      const { data: already } = await context.supabase.rpc('has_deal_pack', { p_listing_id: data.listingId });
      if (already) throw new Error('This listing already has a Deal Pack. No payment has been taken.');
    }
    if (offer.kind === 'sub' && !offer.addon && existing?.current_period_end && Date.parse(existing.current_period_end) > Date.now() && ['active','canceled','cancelled','past_due'].includes(existing.status)) throw new Error('Use Manage existing subscription to avoid duplicate billing.');
    const { default: Stripe } = await import('stripe');
    const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
    const customer = existing?.stripe_customer_id ?? (await stripe.customers.create({ email: user.email, metadata: { user_id: context.userId } }, { idempotencyKey: `customer:${context.userId}` })).id;
    const price = offerPriceInCountry(offer, data.countryCode);
    const metadata = { user_id: context.userId, plan_code: offer.code, plan_kind: offer.kind, standard: String(offer.standardAllowance), boosted: String(offer.boostedAllowance), currency: 'AUD', country_code: data.countryCode, catalogue_version: '2026-12', amount_cents: String(price.includingTax), customer_type: offer.customer, ...(data.listingId ? { listing_id: data.listingId } : {}) };
    const origin = new URL(getRequestUrl()).origin;
    const { cataloguePrice } = await import('./billing/catalogue-price.server');
    const priceId = await cataloguePrice(stripe, offer, data.countryCode);
    const returnPath = offer.perListing ? '/deal-desk' : offer.addon ? '/broker-tools' : '/dashboard?checkout=success';
    const session = await stripe.checkout.sessions.create({
      mode: offer.kind === 'sub' ? 'subscription' : 'payment', customer,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${origin}${returnPath}${returnPath.includes('?') ? '&' : '?'}session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${origin}/pricing`, metadata,
      adaptive_pricing: { enabled: true },
      ...(offer.kind === 'sub' ? { subscription_data: { metadata } } : { payment_intent_data: oneTimeStatementDescriptor() }),
    }, { idempotencyKey: `catalogue:${context.userId}:${offer.code}:${data.listingId ?? data.countryCode}:${Math.floor(Date.now() / 1800000)}` });
    if (!session.url) throw new Error('Secure checkout did not return a URL.');
    const { recordCheckoutStarted } = await import('./analytics.server');
    await recordCheckoutStarted(context.userId, offer.code, data.countryCode);
    await import('./owner-alerts.server')
      .then((mod) => mod.notifyCheckoutStarted({
        sessionId: session.id,
        productCode: offer.code,
        productName: offer.name,
        amountMinor: price.includingTax,
        currency: price.currency,
      }))
      .catch((error: unknown) => {
        console.error('Owner checkout alert failed.', { name: error instanceof Error ? error.name : 'Error' });
      });
    return { url: session.url };
  });

export const openBillingPortal = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const key = process.env['STRIPE_SECRET_KEY'];
  if (!key) throw new Error('Billing is not configured.');
  const { data: subscription, error } = await context.supabase.from('subscriptions').select('stripe_customer_id').eq('user_id', context.userId).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error || !subscription?.stripe_customer_id) throw new Error('No existing subscription billing account was found.');
  const { default: Stripe } = await import('stripe');
  const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
  const configuration = await stripe.billingPortal.configurations.create({ business_profile: { headline: 'Utopia.Broker billing' }, features: { invoice_history: { enabled: true }, payment_method_update: { enabled: true }, subscription_cancel: { enabled: true, mode: 'at_period_end' }, subscription_update: { enabled: false } } }, { idempotencyKey: 'utopia:billing:cancel-at-period-end:202612' });
  const portal = await stripe.billingPortal.sessions.create({ configuration: configuration.id, customer: subscription.stripe_customer_id, return_url: `${new URL(getRequestUrl()).origin}/pricing` });
  return { url: portal.url };
});

export const changeBrokerSubscription = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ planCode: z.string().max(80) }).parse(input))
  .handler(async ({ data, context }) => {
    const offer = requireProductOffer(data.planCode);
    if (offer.kind !== 'sub') throw new Error('Choose a broker subscription.');
    const key = process.env['STRIPE_SECRET_KEY'];
    if (!key || !process.env['STRIPE_WEBHOOK_SECRET']) throw new Error('Verified plan changes are not configured. Your existing plan has not changed.');
    const { data: capacityData, error } = await context.supabase.rpc('get_commerce_capacity');
    if (error) throw new Error('Your current capacity could not be checked.');
    const capacity = commerceCapacitySchema.parse(capacityData);
    if (!capacity.subscriptionId || !capacity.periodEnd || Date.parse(capacity.periodEnd) <= Date.now()) throw new Error('No current paid subscription found.');
    assertPlanFits(offer, capacity.activeListings, capacity.activeUsers);
    const { default: Stripe } = await import('stripe');
    const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
    const current = await stripe.subscriptions.retrieve(capacity.subscriptionId);
    const item = current.items.data[0];
    if (!item || current.status !== 'active') throw new Error('Resolve your current billing status before changing plan.');
    const currentCode = item.price.metadata?.product_code ?? current.metadata?.plan_code;
    const currentOffer = currentCode ? getProductOffer(currentCode) : null;
    const taxCountry = taxCountryForSubscriptionPrice(item.price, currentOffer);
    const { cataloguePrice } = await import('./billing/catalogue-price.server');
    const priceId = await cataloguePrice(stripe, offer, taxCountry);
    const currentExTax = currentOffer?.priceAudCentsExTax ?? Math.round((item.price.unit_amount ?? 0) / (taxCountry === 'AU' ? 1.1 : 1));
    const increasing = offer.priceAudCentsExTax > currentExTax;
    await stripe.subscriptions.update(current.id, {
      items: [{ id: item.id, price: priceId, quantity: 1 }],
      proration_behavior: increasing ? 'always_invoice' : 'none',
      payment_behavior: 'pending_if_incomplete',
    }, { idempotencyKey: `change:${current.id}:${offer.code}:${taxCountry}:${Math.floor(Date.now()/1800000)}` });
    return { message: 'Plan change requested. Paid capacity changes only after verified provider confirmation. Check your dashboard and billing account.' };
  });
