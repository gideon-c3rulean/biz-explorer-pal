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
  "casual-6": { name: "Casual 6 Pack", cents: 120000, standard: 6, boosted: 0 },
  "casual-12": { name: "Casual 12 Pack", cents: 195000, standard: 12, boosted: 0 },
  "casual-25": { name: "Casual 25 Pack", cents: 215000, standard: 25, boosted: 0 },
  "casual-50": { name: "Casual 50 Pack", cents: 325000, standard: 50, boosted: 0 },
  "boost-6": { name: "Boosted 6 Pack", cents: 150000, standard: 6, boosted: 6 },
  "boost-12": { name: "Boosted 12 Pack", cents: 255000, standard: 12, boosted: 12 },
  "boost-25": { name: "Boosted 25 Pack", cents: 325000, standard: 25, boosted: 25 },
  "boost-50": { name: "Boosted 50 Pack", cents: 575000, standard: 50, boosted: 50 },
};
const SUB_PLANS: Record<string, { name: string; cents: number; standard: number; boosted: number }> = {
  "sub-base": { name: "Base Subscription", cents: 46000, standard: 10, boosted: 0 },
  "sub-standard": { name: "Standard Subscription", cents: 92000, standard: 25, boosted: 0 },
  "sub-pro": { name: "Pro Subscription", cents: 168000, standard: 50, boosted: 10 },
  "sub-boosted": { name: "Boosted Subscription", cents: 252000, standard: 100, boosted: 50 },
};
const SINGLE_CENTS = 22000;

function withGst(c: number) { return Math.round(c * 1.1); }

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { plan_code, success_url, cancel_url } = await req.json();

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

    const session = await stripe.checkout.sessions.create({
      mode: recurring ? "subscription" : "payment",
      customer,
      line_items: [{
        price_data: {
          currency: "aud",
          unit_amount: withGst(unit.cents),
          product_data: { name: `${unit.name} (incl. GST)` },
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
        amount_cents: String(withGst(unit.cents)),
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
