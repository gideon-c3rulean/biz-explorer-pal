import { BadgeCheck } from "lucide-react";

/**
 * Shown only when an administrator has approved the firm's LinkedIn company page.
 * The flag comes from the public_profiles view, so it can never be set from the browser.
 */
export function VerifiedBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-brand ${className}`}
    >
      <BadgeCheck className="size-3" />
      Verified
    </span>
  );
}
