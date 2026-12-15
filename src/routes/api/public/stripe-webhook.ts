import { createFileRoute } from '@tanstack/react-router';
import Stripe from 'stripe';
import { verifiedCheckout, checkoutMetadataSchema } from '@/lib/billing/verified-payment';
import { acceptStripeWebhook, readStripeWebhookEnv } from '@/lib/billing/stripe-webhook.server';
import { getProductOffer } from '@/lib/commerce-catalogue';
import { subscriptionPriceIsApproved } from '@/lib/billing/catalogue-prices';
import { checkoutPaidSignal, invoicePaidSignal, touchFromStripeMetadata } from '@/lib/analytics-record';
export const Route = createFileRoute('/api/public/stripe-webhook')({ server: { handlers: { POST: async ({ request }) => {
  const accepted = await acceptStripeWebhook(request, readStripeWebhookEnv());
  if (!accepted.ok) return accepted.response;
  const { event, stripeKey: key } = accepted;
  const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
  try {
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data.object;
      if (session.payment_status !== 'paid') return Response.json({ received: true, awaiting_payment: true });
      const { data: seen, error: seenError } = await db.from('payment_events').select('event_id').eq('event_id', event.id).maybeSingle();
      if (seenError) throw new Error('Payment event lookup failed');
      if (seen) return Response.json({ received: true, duplicate: true });
      const m = verifiedCheckout(session);
      const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id ?? null;
      let periodEnd: string | null = null;
      if (subId) { const sub = await stripe.subscriptions.retrieve(subId); const item = sub.items.data[0]; if (item) periodEnd = new Date(item.current_period_end * 1000).toISOString(); }
      const intent = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
      let refunded = false;
      if (intent) {
        const payment = await stripe.paymentIntents.retrieve(intent, { expand: ['latest_charge'] });
        const charge = payment.latest_charge;
        refunded = typeof charge === 'object' && charge !== null && charge.amount_refunded === charge.amount;
      }
      const { error } = await db.rpc('apply_commerce_event', { p_data: {
        event_id: event.id, session_id: session.id, user_id: m.user_id, plan_code: m.plan_code,
        kind: m.plan_kind, standard: m.standard, boosted: m.boosted, amount: m.amount_cents, currency: m.currency,
        payment_intent_id: intent ?? null, refunded, explee_session_id: m.explee_session_id ?? null, subscription_id: subId, customer_id: typeof session.customer === 'string' ? session.customer : null, period_end: periodEnd, listing_id: m.listing_id ?? null,
      } });
      if (error) throw new Error('Payment transaction failed');
      const paid = checkoutPaidSignal({ type: event.type, paymentStatus: session.payment_status, stripeEventId: event.id, userId: m.user_id, product: m.plan_code, countryCode: m.country_code ?? null });
      if (paid) { const { recordPaidEvent } = await import('@/lib/analytics.server'); await recordPaidEvent(paid, touchFromStripeMetadata(session.metadata)); }
    } else if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted' || event.type === 'invoice.paid' || event.type === 'invoice.payment_failed') {
      const invoice = event.type === 'invoice.paid' || event.type === 'invoice.payment_failed' ? event.data.object as Stripe.Invoice : null;
      const invoiceSub = invoice?.parent?.subscription_details?.subscription;
      const id = invoice ? typeof invoiceSub === 'string' ? invoiceSub : invoiceSub?.id : (event.data.object as Stripe.Subscription).id;
      if (!id) return Response.json({ received: true });
      // Retrieve current provider state rather than trusting a stale event snapshot.
      const sub = await stripe.subscriptions.retrieve(id);
      const item = sub.items.data[0];
      const code = item?.price.metadata['product_code'] ?? sub.metadata['plan_code'];
      const offer = code ? getProductOffer(code) : null;
      if (offer?.kind === 'sub' && item) {
        if (item.quantity !== 1 || !subscriptionPriceIsApproved(offer, item.price)) throw new Error('Subscription price is not approved');
        const periodEnd = new Date(item.current_period_end * 1000).toISOString();
        const status = event.type === 'invoice.payment_failed' ? 'past_due' : sub.status;
        const stillPaid = ['active', 'canceled', 'cancelled'].includes(status) && Date.parse(periodEnd) > Date.now();
        const userId = sub.metadata['user_id'];
        if (offer.addon) {
          if (!userId) throw new Error('Add-on update failed');
          const { error } = await db.rpc('sync_broker_addon', { p_subscription_id: id, p_code: offer.code, p_user_id: userId, p_status: status, p_period_end: periodEnd });
          if (error) throw new Error('Add-on update failed');
          const addonPaid = invoicePaidSignal({ type: event.type, stripeEventId: event.id, userId: userId ?? null, product: offer.code, countryCode: typeof sub.metadata['country_code'] === 'string' ? sub.metadata['country_code'] : null, providerLookupKey: item.price.lookup_key ?? null });
          if (addonPaid) { const { recordPaidEvent } = await import('@/lib/analytics.server'); await recordPaidEvent(addonPaid, touchFromStripeMetadata(sub.metadata)); }
          return Response.json({ received: true });
        }
        const { error } = await db.rpc('apply_subscription_snapshot', {
          p_event_id: event.id, p_created: event.created, p_subscription_id: id, p_plan_code: offer.code,
          p_status: status, p_period_end: periodEnd, p_cancel: sub.cancel_at_period_end,
        });
        if (error) throw new Error('Subscription update failed');
        if (!stillPaid && userId) {
          const { data: addonIds, error: endError } = await db.rpc('end_broker_addons', { p_user_id: userId });
          if (endError) throw new Error('Add-on cancellation failed');
          for (const addonId of Array.isArray(addonIds) ? addonIds : []) {
            if (typeof addonId !== 'string') continue;
            await stripe.subscriptions.cancel(addonId);
            const { error: markError } = await db.rpc('mark_addon_provider_cancelled', { p_subscription_id: addonId });
            if (markError) throw new Error('Add-on cancellation failed');
          }
        }
        if (event.type === 'invoice.paid') {
          const invoicePaid = invoicePaidSignal({ type: event.type, stripeEventId: event.id, userId: userId ?? null, product: offer.code, countryCode: typeof sub.metadata['country_code'] === 'string' ? sub.metadata['country_code'] : null, providerLookupKey: item.price.lookup_key ?? null });
          if (invoicePaid) { const { recordPaidEvent } = await import('@/lib/analytics.server'); await recordPaidEvent(invoicePaid, touchFromStripeMetadata(sub.metadata)); }
        }
      } else if (event.type === 'customer.subscription.deleted') {
        // Preserve historical plan structure, updating cancellation only.
        const { error } = await db.from('subscriptions').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('stripe_subscription_id', id).eq('entitlement_model', 'legacy_credits');
        if (error) throw new Error('Historical cancellation failed');
      } else if (event.type === 'invoice.paid') {
        const metadataUser = sub.metadata['user_id'];
        const fallbackPaid = invoicePaidSignal({ type: event.type, stripeEventId: event.id, userId: typeof metadataUser === 'string' ? metadataUser : null, product: typeof code === 'string' ? code : null, countryCode: typeof sub.metadata['country_code'] === 'string' ? sub.metadata['country_code'] : null, providerLookupKey: item?.price.lookup_key ?? null });
        if (fallbackPaid) { const { recordPaidEvent } = await import('@/lib/analytics.server'); await recordPaidEvent(fallbackPaid, touchFromStripeMetadata(sub.metadata)); }
      }
    } else if (event.type === 'charge.refunded') {
      const charge = event.data.object;
      const intent = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id;
      if (intent && charge.amount_refunded === charge.amount) { const { data: seen, error: seenError } = await db.from('payment_events').select('event_id').eq('event_id', event.id).maybeSingle(); if (seenError) throw new Error('Payment event lookup failed'); if (seen) return Response.json({ received: true, duplicate: true }); const { data: purchase, error: lookupError } = await db.from('purchases').select('id').eq('payment_intent_id', intent).maybeSingle(); if (lookupError || !purchase) throw new Error('Awaiting checkout attribution; retry this refund'); const { error } = await db.rpc('apply_listing_refund', { p_event_id: event.id, p_payment_intent: intent }); if (error) throw new Error('Refund transaction failed'); }
    } else if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
      const session = event.data.object; const parsed = checkoutMetadataSchema.safeParse(session.metadata);
      if (parsed.success && parsed.data.explee_session_id) {
        const m = parsed.data;
        const onboardingId = m.explee_session_id;
        if (!onboardingId) return Response.json({ received: true });
        const { data: onboarding, error } = await db.from('explee_onboarding_sessions').select('id,user_id,country,source,customer_type').eq('id', onboardingId).eq('user_id', m.user_id).maybeSingle();
        if (error) throw new Error('Checkout attribution could not be loaded');
        if (onboarding) {
          const { error: recordError } = await db.from('explee_funnel_events').insert({ session_id: onboarding.id, user_id: onboarding.user_id, event_name: 'payment_failed', country: onboarding.country, source: onboarding.source, customer_type: onboarding.customer_type, properties: { provider_event_id: event.id, reason: event.type === 'checkout.session.expired' ? 'checkout_abandoned' : 'payment_failed' } });
          if (recordError && recordError.code !== '23505') throw new Error('Checkout outcome could not be recorded');
        }
      }
    }
    return Response.json({ received: true });
  } catch { console.error('Verified payment event processing failed', { eventId: event.id, type: event.type }); return new Response('Payment event processing failed', { status: 500 }); }
} } } });
