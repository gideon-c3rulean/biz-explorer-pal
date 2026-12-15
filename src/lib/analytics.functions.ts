import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const trackInputSchema = z.object({
  event: z.string().max(80),
  props: z.unknown().optional(),
  path: z.string().max(200).optional(),
  utm_source: z.string().max(100).optional(),
  utm_medium: z.string().max(100).optional(),
  utm_campaign: z.string().max(220).optional(),
  referrer: z.string().max(500).optional(),
});

export const trackFunnelEvent = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => trackInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { recordClientEvent } = await import("./analytics.server");
      return await recordClientEvent(data);
    } catch (error) {
      const code = error instanceof Error && "code" in error ? String(error.code) : undefined;
      console.error("Funnel event was not recorded", { code });
      return { recorded: false };
    }
  });

export const attachFunnelIdentity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { attachAnonymousUser } = await import("./analytics.server");
    return attachAnonymousUser(context.userId);
  });
