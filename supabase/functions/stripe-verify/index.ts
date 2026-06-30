// Verifies a Stripe Checkout Session post-redirect and grants ad credits / activates subscription.
// Avoids requiring a publicly-signed webhook endpoint during development.
import Stripe from "https://esm.sh/stripe@17.5.0?target=denonext";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { session_id } = await req.json();
    if (!session_id) return new Response(JSON.stringify({ error: "session_id required" }), { status: 400, headers: corsHeaders });

    const authHeader = req.headers.get("Authorization") ?? "";
    const userSupa = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userSupa.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "Not authenticated" }), { status: 401, headers: corsHeaders });

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, { apiVersion: "2024-12-18.acacia" });
    const session = await stripe.checkout.sessions.retrieve(session_id);
    if (session.metadata?.user_id !== user.id) {
      return new Response(JSON.stringify({ error: "Session does not belong to user" }), { status: 403, headers: corsHeaders });
    }
    if (session.payment_status !== "paid" && session.status !== "complete") {
      return new Response(JSON.stringify({ ok: false, status: session.status }), { headers: corsHeaders });
    }

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const planCode = session.metadata!.plan_code;
    const kind = session.metadata!.plan_kind;
    const standard = parseInt(session.metadata!.standard ?? "0", 10);
    const boosted = parseInt(session.metadata!.boosted ?? "0", 10);
    const amount = parseInt(session.metadata!.amount_cents ?? "0", 10);

    // idempotency via purchases.stripe_session_id unique
    const { data: existing } = await admin.from("purchases").select("id").eq("stripe_session_id", session.id).maybeSingle();
    if (existing) return new Response(JSON.stringify({ ok: true, already: true }), { headers: corsHeaders });

    await admin.from("purchases").insert({
      user_id: user.id,
      stripe_session_id: session.id,
      type: kind === "sub" ? "subscription" : "ad_pack",
      plan_code: planCode,
      amount_cents: amount,
      status: "paid",
    });

    if (kind === "sub") {
      const subId = session.subscription as string | null;
      let periodEnd: string | null = null;
      if (subId) {
        const sub = await stripe.subscriptions.retrieve(subId);
        periodEnd = new Date(sub.current_period_end * 1000).toISOString();
      }
      await admin.from("subscriptions").upsert({
        user_id: user.id,
        stripe_subscription_id: subId,
        stripe_customer_id: session.customer as string,
        plan_code: planCode,
        status: "active",
        standard_quota: standard,
        boosted_quota: boosted,
        used_standard: 0,
        used_boosted: 0,
        current_period_end: periodEnd,
      }, { onConflict: "stripe_subscription_id" });
    }

    // grant credits (packs + single + sub all grant the listed quotas)
    const { data: credits } = await admin.from("ad_credits").select("*").eq("user_id", user.id).maybeSingle();
    if (credits) {
      await admin.from("ad_credits").update({
        standard_remaining: credits.standard_remaining + standard,
        boosted_remaining: credits.boosted_remaining + boosted,
        updated_at: new Date().toISOString(),
      }).eq("user_id", user.id);
    } else {
      await admin.from("ad_credits").insert({
        user_id: user.id,
        standard_remaining: standard,
        boosted_remaining: boosted,
      });
    }

    return new Response(JSON.stringify({ ok: true, granted: { standard, boosted } }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("verify error", e);
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 500, headers: corsHeaders });
  }
});
