import { createServerFn } from '@tanstack/react-start';
import { getCookie, getRequestUrl, setResponseHeader } from '@tanstack/react-start/server';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { ENABLED_COUNTRIES, getCountry } from './geo';
import { customerTypeSchema, EXPLEE_SESSION_COOKIE, expleeSessionPayloadSchema } from './explee';
import { offerPriceInCountry, requireProductOffer } from './commerce-catalogue';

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
    if (data.customerType === 'private_seller' && offer.code !== 'single-listing') {
      throw new Error('Choose the private-seller single-listing product.');
    }
    if (data.customerType === 'broker' && offer.customer === 'private_seller') {
      throw new Error('Choose a broker subscription or casual pack.');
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
      const customers = await stripe.customers.list({ email: user.email, limit: 1 });
      const customer = customers.data[0]?.id ?? (await stripe.customers.create({
        email: user.email,
        metadata: { user_id: context.userId },
      })).id;
      const country = getCountry(data.countryCode);
      const price = offerPriceInCountry(offer, data.countryCode);
      const origin = new URL(getRequestUrl()).origin;
      const metadata = {
        user_id: context.userId,
        plan_code: offer.code,
        plan_kind: offer.kind,
        standard: String(offer.standardAllowance),
        boosted: String(offer.boostedAllowance),
        currency: country.currency,
        amount_cents: String(price.includingTax),
        explee_session_id: onboarding.id,
        customer_type: data.customerType,
      };
      const session = await stripe.checkout.sessions.create({
        mode: offer.kind === 'sub' ? 'subscription' : 'payment',
        customer,
        line_items: [{
          price_data: {
            currency: country.currency.toLowerCase(),
            unit_amount: price.includingTax,
            product_data: { name: price.tax.rate > 0 ? `${offer.name} (incl. ${price.tax.label})` : offer.name },
            ...(offer.kind === 'sub' ? { recurring: { interval: 'month' } } : {}),
          },
          quantity: 1,
        }],
        success_url: `${origin}/explee?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/explee?checkout=cancelled`,
        metadata,
        ...(offer.kind === 'sub' ? { subscription_data: { metadata } } : {}),
      });
      if (!session.url) throw new Error('The payment provider did not return a checkout URL.');
      return { url: session.url };
    } catch (error) {
      console.error('Explee checkout creation failed', error instanceof Error ? error.message : 'unknown error');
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
    const { data: listing, error: readError } = await context.supabase
      .from('listings')
      .select('id, slug')
      .eq('id', listingId)
      .eq('owner_id', context.userId)
      .single();
    if (readError) throw new Error('Your listing was fulfilled but could not be reloaded. Open your dashboard to review it.');
    return { listingId: listing.id, slug: listing.slug, url: `/listings/${listing.slug}` };
  });
