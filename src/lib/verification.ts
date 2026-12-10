import { z } from "zod";

/**
 * Browser-safe verification rules.
 *
 * A firm is marked verified only after an administrator approves the LinkedIn
 * company page it submitted. Nothing in this module can grant that status —
 * it only validates what a firm is allowed to send.
 */

export const VERIFICATION_STATUSES = ["pending", "approved", "rejected"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export type VerificationRow = {
  id: string;
  user_id: string;
  firm_name: string;
  linkedin_company_url: string;
  linkedin_profile_url: string | null;
  website_url: string | null;
  status: VerificationStatus;
  review_notes: string | null;
  reviewed_at: string | null;
  created_at: string;
};

/** Drop query strings and fragments so `?viewAs=…` does not break the check. */
function bareUrl(value: string): string {
  return value.trim().split(/[?#]/)[0] ?? "";
}

export const LINKEDIN_COMPANY_PATTERN =
  /^https:\/\/(www\.)?linkedin\.com\/company\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\/?$/i;

export const LINKEDIN_PROFILE_PATTERN =
  /^https:\/\/(www\.)?linkedin\.com\/in\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\/?$/i;

export function isLinkedInCompanyUrl(value: string): boolean {
  return LINKEDIN_COMPANY_PATTERN.test(bareUrl(value));
}

export function isLinkedInProfileUrl(value: string): boolean {
  return LINKEDIN_PROFILE_PATTERN.test(bareUrl(value));
}

export function isFirmWebsiteUrl(value: string): boolean {
  return /^https?:\/\/[^\s.]+\.[^\s.]{2,}(\/[^\s]*)?$/i.test(bareUrl(value));
}

export const verificationSubmissionSchema = z.object({
  firm_name: z
    .string()
    .trim()
    .min(2, "Enter your firm name.")
    .max(200, "That firm name is too long."),
  linkedin_company_url: z
    .string()
    .trim()
    .min(1, "Your LinkedIn company page address is required.")
    .max(600, "That address is too long.")
    .refine(
      (value) => isLinkedInCompanyUrl(value),
      "Use your firm's LinkedIn company page, for example https://www.linkedin.com/company/your-firm",
    ),
  linkedin_profile_url: z
    .string()
    .trim()
    .max(600, "That address is too long.")
    .optional()
    .refine(
      (value) => !value || isLinkedInProfileUrl(value),
      "Use a LinkedIn profile address, for example https://www.linkedin.com/in/your-name",
    ),
  website_url: z
    .string()
    .trim()
    .max(300, "That address is too long.")
    .optional()
    .refine(
      (value) => !value || isFirmWebsiteUrl(value),
      "Enter your firm website as a full address, for example https://yourfirm.com",
    ),
});

export type VerificationSubmission = z.infer<typeof verificationSubmissionSchema>;

export const verificationReviewSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["approved", "rejected"]),
  notes: z.string().trim().max(2000, "That note is too long.").optional(),
});

export function verificationStatusLabel(status: VerificationStatus): string {
  if (status === "approved") return "Verified";
  if (status === "rejected") return "Not approved";
  return "Waiting for review";
}

/** Copy shown to the firm. Never implies an outcome the administrator has not given. */
export function verificationStatusBlurb(status: VerificationStatus): string {
  if (status === "approved") {
    return "Your LinkedIn company page was approved. Buyers now see your firm as verified.";
  }
  if (status === "rejected") {
    return "We could not approve that LinkedIn company page. Update the address and submit it again.";
  }
  return "An administrator is checking your LinkedIn company page. This usually takes one business day.";
}
