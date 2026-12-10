import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  verificationReviewSchema,
  verificationSubmissionSchema,
  type VerificationRow,
} from "./verification";

const FIELDS =
  "id, user_id, firm_name, linkedin_company_url, linkedin_profile_url, website_url, status, review_notes, reviewed_at, created_at";

/** The firm's own verification request, scoped to the caller. */
export const getBrokerageVerification = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("brokerage_verifications")
      .select(FIELDS)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error("Your verification status could not be loaded.");
    return (data as VerificationRow | null) ?? null;
  });

/**
 * Submit or resubmit a LinkedIn company page. The outcome is always reset to
 * "pending" here — a browser can never write "approved".
 */
export const submitBrokerageVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => verificationSubmissionSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: existing, error: readError } = await context.supabase
      .from("brokerage_verifications")
      .select("status")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (readError) throw new Error("Your verification status could not be loaded.");
    if (existing?.status === "approved") {
      throw new Error("Your firm is already verified. Contact support if the page needs changing.");
    }

    const { data: row, error } = await context.supabase
      .from("brokerage_verifications")
      .upsert(
        {
          user_id: context.userId,
          firm_name: data.firm_name,
          linkedin_company_url: data.linkedin_company_url.trim(),
          linkedin_profile_url: data.linkedin_profile_url?.trim() || null,
          website_url: data.website_url?.trim() || null,
          status: "pending",
          review_notes: null,
          reviewed_by: null,
          reviewed_at: null,
        },
        { onConflict: "user_id" },
      )
      .select(FIELDS)
      .single();

    if (error) throw new Error("Your verification request could not be saved. Please try again.");
    return row as VerificationRow;
  });

/** Administrator-only review. Role is checked through the caller's own client first. */
export const reviewBrokerageVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => verificationReviewSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: allowed, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleError || !allowed) throw new Error("Administrator access is required.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = new Date().toISOString();

    const { error } = await supabaseAdmin
      .from("brokerage_verifications")
      .update({
        status: data.status,
        review_notes: data.notes?.trim() || null,
        reviewed_by: context.userId,
        reviewed_at: now,
        updated_at: now,
      })
      .eq("id", data.id);
    if (error) throw new Error("The verification decision could not be saved.");

    const { error: auditError } = await supabaseAdmin.from("audit_logs").insert({
      user_id: context.userId,
      action: "brokerage_verification_reviewed",
      entity_id: data.id,
      details: { status: data.status },
    });
    if (auditError) throw new Error("The decision was saved, but its audit record failed.");

    return { ok: true };
  });
