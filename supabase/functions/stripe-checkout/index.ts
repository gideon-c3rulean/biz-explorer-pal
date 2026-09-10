// Creates a Stripe Checkout Session for an ad pack, subscription, or single listing.
import Stripe from "https://esm.sh/stripe@17.5.0?target=denonext";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type PlanKind = "pack" | "sub" | "single";

const AD_PACKS: Record<string, { name: string; cents: number; standard: number; boosted: number }> = {
  "casual-6": { name: "Casual 6 Pack", cents: 12000, standard: 6, boosted: 0 },
  "casual-12": { name: "Casual 12 Pack", cents: 24000, standard: 12, boosted: 0 },
  "casual-25": { name: "Casual 25 Pack", cents: 50000, standard: 25, boosted: 0 },
  "casual-50": { name: "Casual 50 Pack", cents: 100000, standard: 50, boosted: 0 },
  "boost-6": { name: "Boosted 6 Pack", cents: 18000, standard: 6, boosted: 6 },
  "boost-12": { name: "Boosted 12 Pack", cents: 36000, standard: 12, boosted: 12 },
  "boost-25": { name: "Boosted 25 Pack", cents: 75000, standard: 25, boosted: 25 },
  "boost-50": { name: "Boosted 50 Pack", cents: 150000, standard: 50, boosted: 50 },
};
const SUB_PLANS: Record<string, { name: string; cents: number; standard: number; boosted: number }> = {
  "sub-base": { name: "Base Subscription", cents: 20000, standard: 10, boosted: 0 },
  "sub-standard": { name: "Standard Subscription", cents: 50000, standard: 25, boosted: 0 },
  "sub-pro": { name: "Pro Subscription", cents: 110000, standard: 50, boosted: 10 },
  "sub-boosted": { name: "Boosted Subscription", cents: 250000, standard: 100, boosted: 50 },
};
const SINGLE_CENTS = 20000;

// Market pricing — keep in sync with src/lib/geo.ts.
const FX_FROM_AUD: Record<string, number> = {
  AUD: 1, NZD: 1.09, USD: 0.66, GBP: 0.52, CAD: 0.9, EUR: 0.61, SGD: 0.89, ZAR: 12.2, IDR: 10500,
};
const MARKETS: Record<string, { currency: string; divisor: number; tax: number }> = {
  AU: { currency: "AUD", divisor: 100, tax: 0.1 },
  NZ: { currency: "NZD", divisor: 100, tax: 0.15 },
  US: { currency: "USD", divisor: 100, tax: 0 },
  GB: { currency: "GBP", divisor: 100, tax: 0.2 },
  CA: { currency: "CAD", divisor: 100, tax: 0 },
  IE: { currency: "EUR", divisor: 100, tax: 0.23 },
  SG: { currency: "SGD", divisor: 100, tax: 0.09 },
  ZA: { currency: "ZAR", divisor: 100, tax: 0.15 },
  ID: { currency: "IDR", divisor: 1, tax: 0.11 },
};

/** AUD cents → the market's Stripe unit_amount, inclusive of local tax. */
function localAmount(audCents: number, market: { currency: string; divisor: number; tax: number }) {
  const rate = FX_FROM_AUD[market.currency] ?? 1;
  const major = (audCents / 100) * rate;
  const rounded = market.currency === "IDR" ? Math.round(major / 1000) * 1000 : Math.round(major);
  return Math.round(rounded * market.divisor * (1 + market.tax));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { plan_code, country_code, success_url, cancel_url } = await req.json();
    const market = MARKETS[String(country_code ?? "AU").toUpperCase()] ?? MARKETS.AU;

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const authHeader = req.headers.get("Authorization") ?? "";
    const supa = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await supa.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "Not authenticated" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, { apiVersion: "2024-12-18.acacia" });

    let kind: PlanKind = "pack";
    let unit = AD_PACKS[plan_code];
    let recurring = false;
    if (!unit) {
      const sub = SUB_PLANS[plan_code];
      if (sub) { unit = sub; kind = "sub"; recurring = true; }
      else if (plan_code === "single-listing") { unit = { name: "Single Listing", cents: SINGLE_CENTS, standard: 1, boosted: 0 }; kind = "single"; }
    }
    if (!unit) return new Response(JSON.stringify({ error: "Unknown plan" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    // reuse customer
    const customers = await stripe.customers.list({ email: user.email!, limit: 1 });
    const customer = customers.data[0]?.id ?? (await stripe.customers.create({ email: user.email!, metadata: { user_id: user.id } })).id;

    const amount = localAmount(unit.cents, market);
    const session = await stripe.checkout.sessions.create({
      mode: recurring ? "subscription" : "payment",
      customer,
      line_items: [{
        price_data: {
          currency: market.currency.toLowerCase(),
          unit_amount: amount,
          product_data: { name: market.tax > 0 ? `${unit.name} (incl. tax)` : unit.name },
          ...(recurring ? { recurring: { interval: "month" } } : {}),
        },
        quantity: 1,
      }],
      success_url: success_url ?? `${req.headers.get("origin")}/dashboard?checkout=success`,
      cancel_url: cancel_url ?? `${req.headers.get("origin")}/pricing?checkout=cancelled`,
      metadata: {
        user_id: user.id,
        plan_code,
        plan_kind: kind,
        standard: String(unit.standard),
        boosted: String(unit.boosted),
        currency: market.currency,
        amount_cents: String(amount),
      },
      ...(recurring
        ? { subscription_data: { metadata: { user_id: user.id, plan_code, standard: String(unit.standard), boosted: String(unit.boosted) } } }
        : {}),
    });

    return new Response(JSON.stringify({ url: session.url }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("checkout error", e);
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
