import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const signupInput = z.object({
  userId: z.string().uuid(),
});

function logFailure(error: unknown) {
  console.error("Owner alert failed.", {
    name: error instanceof Error ? error.name : "Error",
  });
}

/** After a successful sign-up. The account type and country are read on the server. */
export const reportOwnerSignup = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => signupInput.parse(input))
  .handler(async ({ data }) => {
    try {
      const { notifySignupByUserId } = await import("./owner-alerts.server");
      await notifySignupByUserId(data.userId);
    } catch (error) {
      logFailure(error);
    }
    return { ok: true as const };
  });

/** After a listing draft has been saved. Alerts only when it is the account's first. */
export const reportFirstListing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    try {
      const { notifyFirstListingForUser } = await import("./owner-alerts.server");
      await notifyFirstListingForUser(context.userId, 1);
    } catch (error) {
      logFailure(error);
    }
    return { ok: true as const };
  });
