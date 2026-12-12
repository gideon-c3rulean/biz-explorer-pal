// Read-only historical checkout return; browser requests never create paid entitlements.
import Stripe from 'https://esm.sh/stripe@17.5.0?target=denonext';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Content-Type': 'application/json' };
Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers });
  try {
    const url = Deno.env.get('SUPABASE_URL'); const publicKey = Deno.env.get('SUPABASE_ANON_KEY'); const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
    if (!url || !publicKey || !stripeKey) return new Response(JSON.stringify({ error: 'Payment lookup is not configured.' }), { status: 503, headers });
    const { session_id } = await request.json();
    if (typeof session_id !== 'string' || !/^cs_[A-Za-z0-9_]{1,200}$/.test(session_id)) return new Response(JSON.stringify({ error: 'Invalid checkout reference.' }), { status: 400, headers });
    const client = createClient(url, publicKey, { global: { headers: { Authorization: request.headers.get('Authorization') ?? '' } } });
    const { data: { user } } = await client.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: 'Not authenticated' }), { status: 401, headers });
    const stripe = new Stripe(stripeKey);
    const session = await stripe.checkout.sessions.retrieve(session_id);
    if (session.metadata?.['user_id'] !== user.id) return new Response(JSON.stringify({ error: 'Checkout not found' }), { status: 404, headers });
    const { data: purchase, error } = await client.from('purchases').select('id,status').eq('user_id', user.id).eq('stripe_session_id', session.id).maybeSingle();
    if (error) throw new Error('Payment lookup failed');
    return new Response(JSON.stringify({ ok: purchase?.status === 'paid', awaiting_verified_event: !purchase, payment_status: session.payment_status }), { headers });
  } catch { return new Response(JSON.stringify({ error: 'Payment lookup failed.' }), { status: 500, headers }); }
});
