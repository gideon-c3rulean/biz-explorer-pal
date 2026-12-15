/**
 * Server adapter for owner alerts. Call only after the user's write has
 * committed. Failures are logged and swallowed. Resend is optional: with
 * RESEND_API_KEY or TRANSACTIONAL_EMAIL_FROM unset, nothing is sent.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  OWNER_ALERT_FRESH_MS,
  OWNER_ALERT_TIMEOUT_MS,
  deliverOwnerAlert,
  isFirstListingBatch,
  isRecentTimestamp,
  ownerAlertRecipient,
  runOwnerAlert,
  type OwnerAlertInput,
  type OwnerAlertStore,
} from "@/lib/owner-alerts";
import {
  readTransactionalEmailEnv,
  sendTransactionalEmail,
  type TransactionalEmail,
} from "@/lib/transactional-email.server";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function runAlert(task: () => Promise<void>): Promise<void> {
  return runOwnerAlert(task, OWNER_ALERT_TIMEOUT_MS);
}

function alertStore(): OwnerAlertStore {
  return {
    async claim(eventType, entityKey) {
      const { error } = await supabaseAdmin.from("owner_alerts_sent").insert({
        event_type: eventType,
        entity_key: entityKey,
      });
      if (!error) return "claimed";
      if (error.code === "23505") return "duplicate";
      throw Object.assign(new Error("Owner alert claim failed"), { code: error.code });
    },
    async countSince(eventType, sinceIso) {
      const { count, error } = await supabaseAdmin
        .from("owner_alerts_sent")
        .select("id", { count: "exact", head: true })
        .eq("event_type", eventType)
        .gte("created_at", sinceIso);
      if (error) throw Object.assign(new Error("Owner alert count failed"), { code: error.code });
      return count ?? 0;
    },
  };
}

function sendAlert(message: TransactionalEmail) {
  return sendTransactionalEmail(message, readTransactionalEmailEnv(), fetch, {
    timeoutMs: OWNER_ALERT_TIMEOUT_MS,
  });
}

async function deliver(input: OwnerAlertInput): Promise<void> {
  await deliverOwnerAlert(input, {
    store: alertStore(),
    send: sendAlert,
    recipient: ownerAlertRecipient(),
    timeoutMs: OWNER_ALERT_TIMEOUT_MS,
  });
}

function metadataString(meta: unknown, key: string): string | null {
  if (!meta || typeof meta !== "object") return null;
  const value = (meta as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}

export async function notifySignupByUserId(userId: string): Promise<void> {
  await runAlert(async () => {
    if (!UUID.test(userId)) return;
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (error || !data.user) return;
    const createdAt = data.user.created_at;
    if (!isRecentTimestamp(createdAt, Date.now(), OWNER_ALERT_FRESH_MS)) return;

    let accountType = metadataString(data.user.user_metadata, "account_type");
    let country = metadataString(data.user.user_metadata, "country");
    if (!accountType || !country) {
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("account_type, country")
        .eq("user_id", userId)
        .maybeSingle();
      accountType = accountType ?? profile?.account_type ?? null;
      country = country ?? profile?.country ?? null;
    }

    await deliver({
      event: "signup",
      userId,
      accountType: accountType ?? "",
      country,
      email: data.user.email ?? null,
    });
  });
}

export async function notifyFirstListingForUser(
  userId: string,
  createdCount: number,
): Promise<void> {
  await runAlert(async () => {
    if (!UUID.test(userId)) return;
    const { count, error: countError } = await supabaseAdmin
      .from("listings")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", userId);
    if (countError || count == null || !isFirstListingBatch(count, createdCount)) return;

    const { data: listing, error } = await supabaseAdmin
      .from("listings")
      .select("id, title, created_at")
      .eq("owner_id", userId)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error || !listing) return;
    if (!isRecentTimestamp(listing.created_at, Date.now(), OWNER_ALERT_FRESH_MS)) return;

    await deliver({
      event: "first_listing",
      listingId: listing.id,
      title: listing.title,
    });
  });
}

export async function notifyDealPackGenerated(input: {
  listingId: string;
  billing: "free_credit" | "paid";
}): Promise<void> {
  await runAlert(async () => {
    await deliver({
      event: "deal_pack",
      listingId: input.listingId,
      billing: input.billing,
    });
  });
}

export async function notifyCheckoutStarted(input: {
  sessionId: string;
  productCode: string;
  productName: string;
  amountMinor: number | null;
  currency: string | null;
}): Promise<void> {
  await runAlert(async () => {
    await deliver({
      event: "checkout_started",
      sessionId: input.sessionId,
      productCode: input.productCode,
      productName: input.productName,
      amountMinor: input.amountMinor,
      currency: input.currency,
    });
  });
}
